import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import laneTop from './assets/lane-top.svg';
import laneJungle from './assets/lane-jungle.svg';
import laneMiddle from './assets/lane-middle.svg';
import laneBottom from './assets/lane-bottom.svg';
import laneUtility from './assets/lane-utility.svg';
import plusIcon from './assets/plus.svg';
import questionIcon from './assets/question.png';
import deleteIcon from './assets/delete.svg';
import exchangeIcon from './assets/exchange.svg';
import downloadIcon from './assets/download.svg';
import undoIcon from './assets/undo.svg';
import xCircleIcon from './assets/x-circle.svg';
import { toBlob } from 'html-to-image';
import { TodayTitles, TodayRelations } from './Insights';
import tierUnranked from './assets/tier-unranked.png';
import pretendardWoff2 from './fonts/PretendardVariable.woff2';

// ───────────────────────── 기본 값 ─────────────────────────
const LANES = ['TOP', 'JNG', 'MID', 'ADC', 'SUP'];
const LANE_LABEL = { TOP: '탑', JNG: '정글', MID: '미드', ADC: '원딜', SUP: '서폿' };
const LANE_ICON = { TOP: laneTop, JNG: laneJungle, MID: laneMiddle, ADC: laneBottom, SUP: laneUtility };
const MAX_PLAYERS = 10;
const STORAGE_KEY = 'bangju-teambuilder-v2';
const FONT = '"Pretendard Variable", Pretendard, -apple-system, system-ui, sans-serif';
const DROP_TEXT = '끌어와서 배치하기';

// 글꼴 파일을 프로젝트 안에 넣어 둠 (외부 서버가 막혀도 항상 Pretendard로 보이게). 라이선스: SIL OFL 1.1
const usePretendard = () => useEffect(() => {
  if (document.getElementById('pretendard-face')) return;
  const st = document.createElement('style');
  st.id = 'pretendard-face';
  st.textContent = `@font-face{font-family:"Pretendard Variable";font-weight:45 920;font-style:normal;font-display:swap;src:url(${pretendardWoff2}) format("woff2-variations");}`;
  document.head.appendChild(st);
}, []);

const CSS = `
.tb-font button, .tb-font input { font-family: inherit; }
@keyframes tbPop { from { opacity: 0; transform: scale(.94) translateY(6px); } to { opacity: 1; transform: none; } }
.tb-pop { animation: tbPop .38s cubic-bezier(.2,.8,.2,1) both; }
.tb-btn { transition: filter .15s, transform .1s; }
.tb-btn:not(:disabled):hover { filter: brightness(1.18); }
.tb-btn:not(:disabled):active { transform: scale(.97); }
.tb-row:hover { background: rgba(255,255,255,.06); }
.tb-card { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
.tb-noscroll { scrollbar-width: none; } .tb-noscroll::-webkit-scrollbar { display: none; }
.tb-list::-webkit-scrollbar { width: 6px; } .tb-list::-webkit-scrollbar-thumb { background: #4b5563; border-radius: 3px; }
.tb-input { width: 100%; height: 34px; box-sizing: border-box; background: #111827; border: none; box-shadow: inset 0 0 0 1px #374151; border-radius: 12px; padding: 0 20px; font-size: 12px; color: #fff; outline: none; transition: box-shadow .15s; }
.tb-input::placeholder { color: #6b7280; }
.tb-input:focus { box-shadow: inset 0 0 0 1px #60a5fa; }
.tb-champ { position: relative; width: 24px; height: 24px; border-radius: 50%; padding: 0; border: none; background: #431407; overflow: hidden; cursor: pointer; flex-shrink: 0; transition: transform .12s, box-shadow .12s; }
.tb-champ:hover { transform: scale(1.12); }
.tb-champ img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tb-champ .tb-x { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.45); opacity: 0; transition: opacity .12s; }
.tb-champ:hover .tb-x { opacity: 1; }
`;

// ───────────────────────── 데이터 ─────────────────────────
const normLane = (raw) => {
  const u = String(raw || '').toUpperCase().trim();
  return { JUNGLE: 'JNG', BOT: 'ADC', BOTTOM: 'ADC', SUPPORT: 'SUP', UTILITY: 'SUP', MIDDLE: 'MID' }[u] || u;
};
const champImg = (id) => (id ? `https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/${id.charAt(0).toUpperCase() + id.slice(1)}_0.jpg` : null);
const matchTime = (s) => `${s.matches?.match_date || ''}#${String(s.match_id).padStart(10, '0')}`;
const isWin = (s) => {
  const win = String(s.matches?.win_team || '').trim().toLowerCase();
  return !!win && String(s.side || '').trim().toLowerCase() === win;
};

// 주 포지션·모스트·승률은 선택된 시즌 기준(그 시즌 기록이 없으면 전체), 최근 10판은 시즌과 무관
const buildProfiles = (allStats, seasonStats) => {
  const byNick = new Map();
  for (const s of allStats) {
    if (!s.nickname) continue;
    if (!byNick.has(s.nickname)) byNick.set(s.nickname, { all: [], season: [] });
    byNick.get(s.nickname).all.push(s);
  }
  for (const s of seasonStats) byNick.get(s.nickname)?.season.push(s);

  const profiles = {};
  for (const [nick, { all, season }] of byNick) {
    const base = season.length ? season : all;
    const laneCount = {};
    const champCount = {};
    for (const s of base) {
      const l = normLane(s.lane);
      if (LANES.includes(l)) laneCount[l] = (laneCount[l] || 0) + 1;
      if (s.champion) champCount[s.champion] = (champCount[s.champion] || 0) + 1;
    }
    const recent = [...all].sort((a, b) => (matchTime(a) < matchTime(b) ? 1 : -1)).slice(0, 10);
    const wins = recent.filter(isWin).length;
    const baseWins = base.filter(isWin).length;
    profiles[nick] = {
      nick,
      games: all.length,
      lanes: Object.entries(laneCount).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([l]) => l),
      champs: Object.entries(champCount).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c),
      recentCount: recent.length,
      wins,
      losses: recent.length - wins,
      // 밸런스용 실력 점수: 판수가 적으면 50%쪽으로 당겨서(가상의 5승 5패를 더함) 우연을 줄임
      rating: (baseWins + 5) / (base.length + 10),
    };
  }
  return profiles;
};

// 검색: 글자 포함 + 초성(ㅇㄹ → 아리) + 영문 아이디
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const toCho = (str) => [...str].map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 ? CHO[Math.floor(c / 588)] : ch; }).join('');
const matches = (query, ...texts) => {
  const q = query.replace(/\s/g, '').toLowerCase();
  if (!q) return true;
  const onlyCho = [...q].every((ch) => CHO.includes(ch));
  return texts.some((t) => { const v = String(t || '').replace(/\s/g, '').toLowerCase(); return v.includes(q) || (onlyCho && toCho(v).includes(q)); });
};

// 챔피언 전체 목록 (한글 이름, 가나다 순) — 라이엇 Data Dragon에서 최신 버전으로
let champCache = null;
let champPromise = null;
const loadChampions = () => {
  if (!champPromise) {
    champPromise = (async () => {
      const versions = await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json();
      const json = await (await fetch(`https://ddragon.leagueoflegends.com/cdn/${versions[0]}/data/ko_KR/champion.json`)).json();
      const list = Object.values(json.data).map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      champCache = { list, error: false };
      return champCache;
    })().catch(() => { champPromise = null; return { list: null, error: true }; }); // 실패하면 다음에 다시 시도
  }
  return champPromise;
};
const useChampions = (enabled) => {
  const [state, setState] = useState(champCache || { list: null, error: false });
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    loadChampions().then((v) => { if (alive) setState(v); }); // 이미 받아 둔 목록이면 바로 끝남
    return () => { alive = false; };
  }, [enabled]);
  return state;
};

const guestProfile = (g) => ({ nick: g.nick, guest: true, games: 0, lanes: g.lanes, champs: g.champs, recentCount: 0, wins: 0, losses: 0, rating: 0.5 });

const emptySlots = () => ({ blue: Array(5).fill(null), red: Array(5).fill(null) });
const loadSaved = () => {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (v && Array.isArray(v.participants) && v.slots?.blue?.length === 5 && v.slots?.red?.length === 5) return { locked: [], guests: [], ...v };
  } catch { /* 저장된 값이 없거나 깨졌으면 새로 시작 */ }
  return { participants: [], slots: emptySlots(), locked: [], guests: [] };
};

// ── 랜덤매치 / 매튜렁(자동 밸런스)
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const combinations = (arr, k) => {
  const out = [];
  const rec = (start, pick) => { if (pick.length === k) { out.push(pick); return; } for (let i = start; i < arr.length; i++) rec(i + 1, [...pick, arr[i]]); };
  rec(0, []);
  return out;
};
const permutations = (arr) => (arr.length <= 1 ? [arr] : arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p])));

// 잠긴 자리는 그대로 두고, 나머지 사람을 빈 자리에 무작위로
const randomMatch = (participants, slots, locked) => {
  const next = { blue: slots.blue.map((n) => (locked.includes(n) ? n : null)), red: slots.red.map((n) => (locked.includes(n) ? n : null)) };
  const free = shuffle(['blue', 'red'].flatMap((t) => next[t].map((n, i) => (n ? null : [t, i])).filter(Boolean)));
  shuffle(participants.filter((n) => !locked.includes(n))).forEach((nick, i) => { if (free[i]) next[free[i][0]][free[i][1]] = nick; });
  return next;
};

// 두 팀의 평균 실력 점수가 최대한 같아지게 나누고(50:50), 팀 안에서는 주 포지션에 맞게 자리 배정
const balanceMatch = (participants, slots, locked, profiles) => {
  const fixed = { blue: slots.blue.map((n) => (locked.includes(n) ? n : null)), red: slots.red.map((n) => (locked.includes(n) ? n : null)) };
  const free = participants.filter((n) => !locked.includes(n));
  const blueFixed = fixed.blue.filter(Boolean), redFixed = fixed.red.filter(Boolean);
  const blueRoom = 5 - blueFixed.length, redRoom = 5 - redFixed.length;
  const total = participants.length;
  const r = (n) => profiles[n]?.rating ?? 0.5;
  const avg = (arr) => (arr.length ? arr.reduce((s, n) => s + r(n), 0) / arr.length : 0.5);

  let best = null;
  for (let k = 0; k <= Math.min(blueRoom, free.length); k++) {
    if (free.length - k > redRoom) continue;
    const blueCount = blueFixed.length + k;
    if (Math.abs(blueCount - (total - blueCount)) > 1) continue; // 인원은 최대한 반반
    for (const pick of combinations(free, k)) {
      const blue = [...blueFixed, ...pick];
      const red = [...redFixed, ...free.filter((n) => !pick.includes(n))];
      const diff = Math.abs(avg(blue) - avg(red)) + Math.random() * 1e-6; // 동점이면 매번 조금 다르게
      if (!best || diff < best.diff) best = { diff, bluePick: pick, redPick: free.filter((n) => !pick.includes(n)) };
    }
  }
  if (!best) return randomMatch(participants, slots, locked);

  const laneScore = (nick, laneIdx) => { const ls = profiles[nick]?.lanes || []; const l = LANES[laneIdx]; return ls[0] === l ? 3 : ls[1] === l ? 2 : 0; };
  const place = (team, members) => {
    const row = [...fixed[team]];
    const openIdx = row.map((n, i) => (n ? null : i)).filter((i) => i !== null);
    const padded = [...members, ...Array(openIdx.length - members.length).fill(null)];
    let bestPerm = padded, bestScore = -1;
    for (const perm of permutations(padded)) {
      const sc = perm.reduce((s, n, j) => s + (n ? laneScore(n, openIdx[j]) : 0), 0) + Math.random() * 1e-3;
      if (sc > bestScore) { bestScore = sc; bestPerm = perm; }
    }
    openIdx.forEach((idx, j) => { row[idx] = bestPerm[j]; });
    return row;
  };
  return { blue: place('blue', best.bluePick), red: place('red', best.redPick) };
};

// ───────────────────────── 작은 조각 ─────────────────────────
// 처음 나타날 때만 스르륵 등장 (진영 바꾸기처럼 자리만 옮길 때는 등장 모션 없이)
function PopIn({ quiet, delay = 0, children, ...rest }) {
  const [animate] = useState(() => !quiet);
  return <div className={animate ? 'tb-pop' : undefined} style={{ animationDelay: `${delay}ms` }} {...rest}>{children}</div>;
}

const C = {
  card: '#374151', lockedCard: '#111f32', sub: 'rgba(255,255,255,0.7)',
  posBg: '#431407', posLine: '#f97316',
  winBg: '#125484', winLine: '#84c0f6', loseBg: '#612741', loseLine: '#f785a2',
  btn: '#125484',
};
const label = { fontSize: 12, fontWeight: 500, letterSpacing: -0.5, color: C.sub, whiteSpace: 'nowrap' };
const chip = (bg, line, r) => ({ boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', background: bg, boxShadow: `inset 0 0 0 1px ${line}`, borderRadius: r, color: line, fontSize: 12, fontWeight: 600, letterSpacing: -0.5 });

// 피그마식 점선 (dash 8·8, 두께 2)
function DashedBox({ radius, opacity = 0.6, color = '#60a5fa' }) {
  return (
    <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
      <rect x="1" y="1" rx={radius} ry={radius} style={{ width: 'calc(100% - 2px)', height: 'calc(100% - 2px)' }} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth="2" strokeDasharray="8 8" />
    </svg>
  );
}

// 닉네임: 폭 100 고정 → 넘치면 min까지 1px씩 줄이고, 그래도 넘치면 maxH 높이 안에서 두 줄
function FitName({ text, base = 24, min = 16, maxH = 46 }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let s = base;
    el.style.whiteSpace = 'nowrap';
    el.style.fontSize = `${s}px`;
    while (el.scrollWidth > el.clientWidth && s > min) { s -= 1; el.style.fontSize = `${s}px`; }
    const needWrap = el.scrollWidth > el.clientWidth;
    if (needWrap) { s = base; el.style.whiteSpace = 'normal'; el.style.fontSize = `${s}px`; while ((el.scrollHeight > maxH || el.scrollWidth > el.clientWidth) && s > 11) { s -= 1; el.style.fontSize = `${s}px`; } }
  }, [text, base, min, maxH]);
  // 글자 크기·줄바꿈은 위에서 직접 맞춤 (React가 덮어쓰지 않도록 style에는 넣지 않음)
  return (
    <div ref={ref} style={{ width: 100, fontWeight: 700, letterSpacing: 0.5, color: '#fff', lineHeight: 1.2, wordBreak: 'break-all', overflow: 'hidden' }}>
      {text}
    </div>
  );
}

// 피그마 잠금 아이콘(status=off/on): 고리 왼쪽 다리가 내려오며 잠기는 모양으로 자연스럽게 바뀜
const LOCK_OPEN = 'M9 8.75 L9 3.15006 C9 -0.05019 3 -0.04991 3 3.15006 C3 6.35002 3 6.61663 3 6.34994';
const LOCK_CLOSED = 'M9 9.75 L9 3.15007 C9 -0.05016 3 -0.04989 3 3.15007 C3 6.35003 3 9.25 3 8.98331';
function LockIcon({ locked }) {
  return (
    <svg width="12" height="17" viewBox="0 0 12 17" fill="none" style={{ overflow: 'visible' }}>
      <path style={{ d: `path("${locked ? LOCK_CLOSED : LOCK_OPEN}")`, transition: 'd .28s cubic-bezier(.3,1.4,.5,1), transform .28s' , transform: locked ? 'translateY(0)' : 'translateY(-0.6px)' }} d={locked ? LOCK_CLOSED : LOCK_OPEN} stroke="#C3C6CA" strokeWidth="1.5" strokeLinecap="round" />
      <rect y="8.74976" width="12" height="8" rx="2" fill="#C3C6CA" />
    </svg>
  );
}

const PosRow = ({ p }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <span style={label}>주 포지션</span>
    <div style={{ width: 80, display: 'flex', gap: 4 }}>
      {p.lanes.length ? p.lanes.map((l) => <span key={l} style={{ ...chip(C.posBg, C.posLine, 12), width: 38, height: 28 }}>{LANE_LABEL[l]}</span>)
        : <span style={{ ...label, lineHeight: '28px' }}>기록 없음</span>}
    </div>
  </div>
);
const MostRow = ({ p }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <span style={label}>모스트</span>
    <div style={{ width: 80, display: 'flex', gap: 4 }}>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ width: 24, height: 24, borderRadius: '50%', background: C.posBg, overflow: 'hidden', flexShrink: 0 }}>
          {p.champs[i] && <img src={champImg(p.champs[i])} alt={p.champs[i]} title={p.champs[i]} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
        </span>
      ))}
    </div>
  </div>
);

// 메인 프레임용 카드 (피그마 Member Card: Default / locked)
function MemberCard({ p, locked = false, onToggleLock }) {
  return (
    <div style={{ width: 530, height: 120, boxSizing: 'border-box', background: locked ? C.lockedCard : C.card, transition: 'background-color .3s ease', borderRadius: 16, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 30, flexShrink: 0 }}>
      <div style={{ width: 108, display: 'flex', flexDirection: 'column', gap: 0 }}>
        <img src={tierUnranked} alt="" draggable={false} style={{ width: 40, height: 40, objectFit: 'contain', marginBottom: -3 }} />
        <div style={{ height: 35, display: 'flex', alignItems: 'center', padding: '0 4px' }}><FitName text={`#${p.nick}`} maxH={35} /></div>
      </div>
      <div style={{ width: 140, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <PosRow p={p} />
        <MostRow p={p} />
      </div>
      <div style={{ width: 2, height: 64, background: C.sub, borderRadius: 12 }} />
      <div style={{ width: 84, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        {p.guest ? <span style={label}>게스트 미지원</span> : <>
        <span style={label}>최근 10판 전적</span>
        <div style={{ display: 'flex', gap: 4 }}>
          {p.recentCount ? (
            <>
              <span style={{ ...chip(C.winBg, C.winLine, 8), width: 40, height: 28 }}>{p.wins}승</span>
              <span style={{ ...chip(C.loseBg, C.loseLine, 8), width: 40, height: 28 }}>{p.losses}패</span>
            </>
          ) : <span style={{ ...label, lineHeight: '28px' }}>기록 없음</span>}
        </div>
        </>}
      </div>
      {onToggleLock && (
        <button
          type="button"
          aria-label={locked ? '잠금 해제' : '잠금'}
          title={locked ? '잠금 해제 (랜덤매치·매튜렁 때 자리가 바뀜)' : '잠금 (랜덤매치·매튜렁 때 이 자리 고정)'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onToggleLock(); }}
          className="tb-btn"
          style={{ width: 24, height: 24, borderRadius: '50%', border: 'none', background: '#374151', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', flexShrink: 0 }}
        >
          <LockIcon locked={locked} />
        </button>
      )}
    </div>
  );
}

// 배치 대기용 작은 카드 (피그마 Member Card_mini)
function MiniCard({ p }) {
  return (
    <div style={{ width: '100%', height: 151, boxSizing: 'border-box', background: C.card, borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 35 }}>
        <img src={tierUnranked} alt="" draggable={false} style={{ width: 26, height: 26, objectFit: 'contain' }} />
        <div style={{ width: 108, padding: '0 4px', boxSizing: 'border-box' }}><FitName text={`#${p.nick}`} base={20} min={14} maxH={35} /></div>
      </div>
      <div style={{ width: 140, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <PosRow p={p} />
        <MostRow p={p} />
      </div>
    </div>
  );
}

// ───────────────────────── 오버레이 공통 (페이드 + 살짝 떠오르기, Esc·바깥 클릭으로 닫기) ─────────────────────────
function useOverlay(open, onClose, onOpen) {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false); // 닫히는 애니메이션 동안만 true
  const wasOpen = useRef(false);
  const onOpenRef = useRef(onOpen);
  useEffect(() => { onOpenRef.current = onOpen; });
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      onOpenRef.current?.();
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(id);
    }
    if (!wasOpen.current) return undefined;
    const t0 = setTimeout(() => { setShown(false); setLeaving(true); }, 0);
    const t1 = setTimeout(() => setLeaving(false), 340);
    return () => { clearTimeout(t0); clearTimeout(t1); };
  }, [open]);
  const mounted = open || leaving;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return { mounted, shown };
}
const POPUP_SCALE = 1.5; // 팝업 창 전체 배율 (화면이 작으면 들어가는 만큼만)
const usePopupScale = (w, h) => {
  const calc = () => Math.min(POPUP_SCALE, (window.innerWidth - 32) / w, (window.innerHeight - 32) / h);
  const [z, setZ] = useState(calc);
  useEffect(() => { const on = () => setZ(calc()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, [w, h]); // eslint-disable-line react-hooks/exhaustive-deps
  return Math.max(0.5, z);
};
function OverlayShell({ shown, onClose, width, height = 480, padding = '24px 16px', column = false, sheet = false, children }) {
  const zoom = usePopupScale(width, height);
  if (sheet) {
    // 모바일: 아래에서 올라오는 시트
    return (
      <div onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        style={{ position: 'fixed', inset: 0, zIndex: 900, background: shown ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0)', transition: 'background .32s ease', display: 'flex', alignItems: 'flex-end', fontFamily: FONT }}>
        <div style={{ width: '100%', maxHeight: '92vh', overflowY: 'auto', boxSizing: 'border-box', background: '#1e2836', borderRadius: '20px 20px 0 0', padding: '12px 12px calc(20px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12,
          transform: shown ? 'none' : 'translateY(100%)', transition: 'transform .32s cubic-bezier(.2,.8,.2,1)' }}>
          <div style={{ width: 40, height: 4, borderRadius: 2, background: '#4b5563', margin: '0 auto' }} />
          {children}
        </div>
      </div>
    );
  }
  return (
    <div onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 900, background: shown ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0)', backdropFilter: shown ? 'blur(2px)' : 'none', transition: 'background .32s ease', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, fontFamily: FONT }}>
      <div style={{ zoom, width, boxSizing: 'border-box', background: '#1e2836', borderRadius: 12, padding, display: 'flex', flexDirection: column ? 'column' : 'row', flexWrap: column ? 'nowrap' : 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16,
        opacity: shown ? 1 : 0, transform: shown ? 'none' : 'translateY(16px) scale(.97)', transition: 'opacity .32s ease, transform .32s cubic-bezier(.2,.8,.2,1)', boxShadow: '0 30px 80px rgba(0,0,0,0.5)' }}>
        {children}
      </div>
    </div>
  );
}
const panelBox = { width: 320, height: 432, boxSizing: 'border-box', background: '#1e2836', boxShadow: 'inset 0 0 0 1px #374151', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' };
const listBg = 'linear-gradient(180deg, #374151 0%, #262d38 100%)';

// 모바일 팀 구성용 축소 카드 (피그마 Member Card_mobile)
const mChip = (bg, line, w) => ({ ...chip(bg, line, 8), width: w, height: 22, fontSize: 11 });
function MobileCard({ p, locked = false, onToggleLock }) {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', background: locked ? C.lockedCard : C.card, transition: 'background-color .3s ease', borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <img src={tierUnranked} alt="" draggable={false} style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: '#fff', letterSpacing: -0.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left' }}>#{p.nick}</span>
        {onToggleLock && (
          <button type="button" aria-label={locked ? '잠금 해제' : '잠금'} className="tb-btn"
            onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onToggleLock(); }}
            style={{ width: 24, height: 24, margin: -2, borderRadius: '50%', border: 'none', background: '#1f2937', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', flexShrink: 0 }}>
            <span style={{ transform: 'scale(.8)', display: 'flex' }}><LockIcon locked={locked} /></span>
          </button>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
        {p.lanes.length ? p.lanes.map((l) => <span key={l} style={mChip(C.posBg, C.posLine, 28)}>{LANE_LABEL[l]}</span>) : <span style={{ ...label, fontSize: 11 }}>기록 없음</span>}
        <span style={{ width: 3 }} />
        {[0, 1, 2].map((i) => (
          <span key={i} style={{ width: 19, height: 19, borderRadius: '50%', background: C.posBg, overflow: 'hidden', flexShrink: 0 }}>
            {p.champs[i] && <img src={champImg(p.champs[i])} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, height: 22 }}>
        {p.guest ? <span style={{ ...label, fontSize: 11 }}>게스트 미지원</span> : <>
          <span style={{ ...label, fontSize: 11, flex: 1, textAlign: 'left' }}>최근 10판</span>
          {p.recentCount ? <><span style={mChip(C.winBg, C.winLine, 34)}>{p.wins}승</span><span style={mChip(C.loseBg, C.loseLine, 34)}>{p.losses}패</span></> : <span style={{ ...label, fontSize: 11 }}>기록 없음</span>}
        </>}
      </div>
    </div>
  );
}

// ───────────────────────── 참가자 고르기 (오버레이) ─────────────────────────
function PickerOverlay({ open, everyone, initial, onConfirm, onClose, mobile }) {
  const [draft, setDraft] = useState(initial);
  const [query, setQuery] = useState('');
  const { mounted, shown } = useOverlay(open, onClose, () => { setDraft(initial); setQuery(''); });
  if (!mounted) return null;
  const isGuest = new Set(everyone.filter((p) => p.guest).map((p) => p.nick));
  const filtered = everyone.filter((p) => matches(query, p.nick));

  const add = (n) => setDraft((d) => (d.includes(n) || d.length >= MAX_PLAYERS ? d : [...d, n]));
  const remove = (n) => setDraft((d) => d.filter((x) => x !== n));
  const box = mobile ? { ...panelBox, width: '100%', height: 'auto', padding: 12 } : { ...panelBox, gap: 8 };
  const head = (title, sub, count) => mobile ? (
    <div style={{ width: '100%', display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
      <span style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>{title}</span>
      <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>{sub.replace('클릭', '탭')}</span>
      <span style={{ marginLeft: 'auto', fontSize: 12, color: '#fff' }}>{count}</span>
    </div>
  ) : (
    <>
      <div style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{title}</div>
      <div style={{ width: '100%', position: 'relative', textAlign: 'center', fontSize: 12, letterSpacing: '-0.015em', color: '#fff' }}>
        {sub}
        <span style={{ position: 'absolute', right: 10, top: 0 }}>{count}</span>
      </div>
    </>
  );
  const list = (names, onClick, dimmed, emptyMsg, mh) => (
    <div className="tb-list" style={{ width: mobile ? '100%' : 286, flex: mobile ? 'none' : 1, height: mobile ? mh : undefined, minHeight: 0, background: listBg, borderRadius: 12, padding: '4px 0', overflowY: 'auto', boxSizing: 'border-box' }}>
      {names.map((n, i) => {
        const dim = dimmed?.(n);
        return (
          <button key={n} className={dim ? '' : 'tb-row'} onClick={() => onClick(n)} disabled={dim}
            style={{ display: 'block', width: '100%', textAlign: 'left', background: 'transparent', border: 'none', borderTop: i ? '1px solid rgba(255,255,255,0.08)' : 'none', padding: mobile ? '9px 12px' : '7px 10px', fontSize: mobile ? 13 : 12, lineHeight: '15px', letterSpacing: '-0.015em', color: dim ? 'rgba(255,255,255,0.3)' : '#fff', cursor: dim ? 'default' : 'pointer' }}>
            {n}{isGuest.has(n) && <span style={{ marginLeft: 6, color: '#9ca3af' }}>게스트</span>}
          </button>
        );
      })}
      {!names.length && emptyMsg && <div style={{ padding: '24px 10px', textAlign: 'center', fontSize: 12, color: '#9ca3af' }}>{emptyMsg}</div>}
    </div>
  );

  return (
    <OverlayShell shown={shown} onClose={onClose} width={1000} sheet={mobile}>
        <div style={box}>
          {head('전체목록', '클릭하여 추가', `(${everyone.length}명)`)}
          <input className="tb-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="닉네임으로 검색" style={{ width: mobile ? '100%' : 286, height: mobile ? 38 : 34, fontSize: mobile ? 13 : 12, flexShrink: 0, marginBottom: mobile ? 8 : 0 }} />
          {list(filtered.map((p) => p.nick), add, (n) => draft.includes(n) || draft.length >= MAX_PLAYERS, query ? '검색 결과가 없어요' : null, '32vh')}
        </div>
        {mobile ? (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, margin: '0 auto' }}><path d="M12 4v16M6 14l6 6 6-6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
        <svg width="146" height="48" viewBox="0 0 146 48" fill="none" style={{ flexShrink: 0 }}>
          <path d="M4 24 H138 M118 4 L138 24 L118 44" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        )}
        <div style={box}>
          {head('참가목록', '클릭하여 제거', `(${draft.length}/${MAX_PLAYERS})`)}
          {list(draft, remove, null, null, '22vh')}
          <div style={{ width: mobile ? '100%' : 286, display: 'flex', gap: 8, marginTop: mobile ? 10 : 1 }}>
            <button className="tb-btn" onClick={() => setDraft([])} style={{ height: 42, padding: '4px 8px', minWidth: 58, borderRadius: 16, border: 'none', background: '#612741', color: '#ff7199', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>초기화</button>
            <button className="tb-btn" onClick={() => onConfirm(draft)} style={{ flex: 1, height: 42, borderRadius: 16, border: 'none', background: C.btn, color: '#fff', fontSize: 16, fontWeight: 600, cursor: 'pointer' }}>인원 확정</button>
          </div>
        </div>
    </OverlayShell>
  );
}

// ───────────────────────── 게스트 추가하기 (오버레이) ─────────────────────────
function GuestOverlay({ open, onClose, onAdd, isTaken }) {
  const [nick, setNick] = useState('');
  const [lanes, setLanes] = useState([]);
  const [champs, setChamps] = useState([]);
  const [query, setQuery] = useState('');
  const { mounted, shown } = useOverlay(open, onClose, () => { setNick(''); setLanes([]); setChamps([]); setQuery(''); });
  const { list: champList, error } = useChampions(open);
  if (!mounted) return null;

  const name = nick.trim();
  const taken = !!name && isTaken(name);
  const nameOk = !!name && !taken;
  const complete = nameOk && lanes.length >= 1 && champs.length === 3; // 세 가지 다 넣어야 추가완료 활성
  const nameOf = (id) => champList?.find((c) => c.id === id)?.name || id;

  const toggleLane = (l) => setLanes((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : cur.length >= 2 ? cur : [...cur, l]));
  const pickChamp = (id) => {
    setChamps((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? [...cur.slice(0, 2), id] : [...cur, id]));
    setQuery('');
  };
  const field = (title, children, extra) => (
    <div style={{ width: 286, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, letterSpacing: '-0.015em', color: '#d9d9d9', lineHeight: '14px' }}>
        <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#d9d9d9' }} />{title}
        {extra && <span style={{ marginLeft: 'auto', letterSpacing: 0, display: 'flex', alignItems: 'center' }}>{extra}</span>}
      </div>
      {children}
    </div>
  );
  const results = champList ? champList.filter((c) => matches(query, c.name, c.id)) : [];

  return (
    <OverlayShell shown={shown} onClose={onClose} width={352} height={545} padding="16px 16px 24px" column>
      <div style={{ ...panelBox, height: 449, gap: 24 }}>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#fff', lineHeight: '24px' }}>게스트 추가하기</div>
        {field('닉네임',
          <input className="tb-input" autoFocus value={nick} maxLength={16} onChange={(e) => setNick(e.target.value)} placeholder="닉네임" />,
          taken ? <span style={{ color: '#f87171' }}>이미 있는 닉네임이에요</span> : null)}
        {field('주 포지션',
          <div style={{ display: 'flex', gap: 4 }}>
            {LANES.map((l) => {
              const on = lanes.includes(l);
              const blocked = !on && lanes.length >= 2;
              return (
                <button key={l} type="button" onClick={() => toggleLane(l)} className="tb-btn" title={blocked ? '최대 2개까지 고를 수 있어요' : undefined}
                  style={{ ...chip(on ? C.posBg : 'transparent', C.posLine, 12), width: 38, height: 28, border: 'none', padding: 0, cursor: blocked ? 'default' : 'pointer', opacity: blocked ? 0.4 : 1, transition: 'background-color .15s, opacity .15s' }}>
                  {LANE_LABEL[l]}
                </button>
              );
            })}
          </div>)}
        {field(`모스트 3`,
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input className="tb-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="챔피언 이름으로 검색" />
            {(
              <div className="tb-list" style={{ height: 158, boxSizing: 'border-box', background: listBg, borderRadius: 12, padding: '16px 10px', overflowY: 'auto' }}>
                {error ? <div style={{ textAlign: 'center', fontSize: 12, color: '#9ca3af', paddingTop: 30 }}>챔피언 목록을 불러오지 못했어요</div>
                  : !champList ? <div style={{ textAlign: 'center', fontSize: 12, color: '#9ca3af', paddingTop: 30 }}>불러오는 중…</div>
                  : !results.length ? <div style={{ textAlign: 'center', fontSize: 12, color: '#9ca3af', paddingTop: 30 }}>검색 결과가 없어요</div>
                  : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 24px)', justifyContent: 'center', columnGap: 4, rowGap: 22 }}>
                      {results.map((c) => (
                        <button key={c.id} type="button" className="tb-champ" onClick={() => pickChamp(c.id)} title={c.name}
                          style={{ boxShadow: champs.includes(c.id) ? `0 0 0 2px ${C.posLine}` : 'none' }}>
                          <img src={champImg(c.id)} alt={c.name} loading="lazy" draggable={false} />
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            )}
          </div>,
          champs.length > 0 && (
            <span style={{ display: 'flex', gap: 3, height: 14, alignItems: 'center' }}>
              {champs.map((id) => (
                <button key={id} type="button" className="tb-champ" onClick={() => pickChamp(id)} title={`${nameOf(id)} 빼기`} style={{ width: 18, height: 18 }}>
                  <img src={champImg(id)} alt={nameOf(id)} draggable={false} />
                  <span className="tb-x"><img src={xCircleIcon} alt="" style={{ width: 14, height: 14 }} /></span>
                </button>
              ))}
              <span style={{ color: '#9ca3af', marginLeft: 2 }}>{champs.length}/3</span>
            </span>
          ))}
      </div>
      <button className="tb-btn" type="button" disabled={!complete} onClick={() => complete && onAdd({ nick: name, lanes, champs })}
        title={complete ? undefined : '닉네임, 주 포지션, 모스트 3을 모두 넣어 주세요'}
        style={{ width: 220, height: 42, flexShrink: 0, borderRadius: 16, border: 'none', background: C.btn, color: '#fff', fontSize: 16, fontWeight: 600, cursor: complete ? 'pointer' : 'not-allowed', opacity: complete ? 1 : 0.35, transition: 'opacity .2s' }}>추가완료</button>
    </OverlayShell>
  );
}

// ───────────────────────── 팀 짜기 ─────────────────────────
export default function TeamBuilder({ allStats, seasonStats, isMobile }) {
  usePretendard();
  const saved = useMemo(loadSaved, []);
  const [guests, setGuests] = useState(saved.guests);
  const baseProfiles = useMemo(() => buildProfiles(allStats, seasonStats), [allStats, seasonStats]);
  const profiles = useMemo(() => { const p = { ...baseProfiles }; for (const g of guests) if (!p[g.nick]) p[g.nick] = guestProfile(g); return p; }, [baseProfiles, guests]);
  const everyone = useMemo(() => Object.values(profiles).sort((a, b) => (a.guest !== b.guest ? (a.guest ? -1 : 1) : b.games - a.games)), [profiles]);

  const [participants, setParticipants] = useState(saved.participants.filter((n) => profiles[n]));
  const [guestOpen, setGuestOpen] = useState(false);
  // 화면이 1200px보다 좁으면 옆으로 스크롤하지 않고 통째로 줄여서 맞춤
  const rootRef = useRef(null);
  const [fitRaw, setFit] = useState(1);
  const M = !!isMobile; // 모바일 레이아웃 (사이트의 isMobile: 폭 768 이하)
  const fit = M ? 1 : fitRaw;
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const on = () => setFit(Math.min(1, el.clientWidth / 1200));
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [slots, setSlots] = useState(saved.slots);
  const [locked, setLocked] = useState(saved.locked);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null);
  const [popKey, setPopKey] = useState(0); // 랜덤매치·매튜렁 때 카드가 다시 나타나는 모션
  const [swapPhase, setSwapPhase] = useState('idle'); // 진영 바꾸기: idle → moving(좌우로 미끄러짐) → reset
  const quietPop = swapPhase !== 'idle';

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ participants, slots, locked, guests })); } catch { /* 저장 불가 환경 */ }
  }, [participants, slots, locked, guests]);

  // ── 되돌리기: 팀 구성이 바뀌기 직전 상태를 쌓아 둠 (최대 30단계)
  const [history, setHistory] = useState([]);
  const stateRef = useRef(null); stateRef.current = { participants, slots, locked, guests };
  const remember = () => setHistory((h) => [...h.slice(-29), stateRef.current]);
  const undo = () => {
    if (!history.length || swapPhase !== 'idle') return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGuests(prev.guests); setParticipants(prev.participants); setSlots(prev.slots); setLocked(prev.locked);
    setSelected(null); setPopKey((k) => k + 1);
  };

  const selectedRef = useRef(selected); selectedRef.current = selected;
  const slotsRef = useRef(slots); slotsRef.current = slots;
  const lockedRef = useRef(locked); lockedRef.current = locked;

  const placed = new Set([...slots.blue, ...slots.red].filter(Boolean));
  const pool = participants.filter((n) => !placed.has(n));

  const confirmPlayers = (list) => {
    remember();
    setGuests((gs) => gs.filter((g) => list.includes(g.nick))); // 참가목록에서 뺀 게스트는 삭제
    setParticipants(list);
    setSlots((s) => ({ blue: s.blue.map((n) => (list.includes(n) ? n : null)), red: s.red.map((n) => (list.includes(n) ? n : null)) }));
    setLocked((l) => l.filter((n) => list.includes(n)));
    setPickerOpen(false);
    setPopKey((k) => k + 1);
  };

  const findSlot = (s, nick) => {
    for (const team of ['blue', 'red']) { const i = s[team].indexOf(nick); if (i >= 0) return [team, i]; }
    return null;
  };
  const canDropOn = (target) => {
    if (target === 'pool') return true;
    const [team, idx] = target.split('-');
    const occ = slotsRef.current[team][+idx];
    return !occ || !lockedRef.current.includes(occ); // 잠긴 카드 자리엔 못 놓음
  };
  const dropTo = (nick, target) => {
    if (!canDropOn(target)) return;
    const from0 = findSlot(slotsRef.current, nick);
    if ((target === 'pool' && !from0) || (from0 && `${from0[0]}-${from0[1]}` === target)) return; // 제자리면 무시
    remember();
    setSlots((s) => {
      const next = { blue: [...s.blue], red: [...s.red] };
      const from = findSlot(next, nick);
      if (target === 'pool') { if (from) next[from[0]][from[1]] = null; return next; }
      const [team, idx] = target.split('-');
      const occupant = next[team][+idx];
      if (from) next[from[0]][from[1]] = occupant; // 자리끼리는 맞바꾸기
      next[team][+idx] = nick;                       // 대기석에서 오면 원래 있던 사람은 대기석으로
      return next;
    });
  };

  // 마우스·터치 공용 드래그 (6px 이상 움직이면 드래그, 아니면 탭으로 선택)
  // 마우스: 6px 이상 움직이면 드래그 / 터치: 0.3초 꾹 누르면 드래그(그냥 밀면 화면 스크롤) / 짧게 탭하면 선택
  const startPointer = (e, nick, kind) => {
    if (e.button !== undefined && e.button !== 0) return;
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (!touch) e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY;
    const ox = sx - rect.left, oy = sy - rect.top;
    let dragging = false, armed = !touch, last = { x: sx, y: sy };
    const targetAt = (x, y) => {
      const t = document.elementFromPoint(x, y)?.closest('[data-drop]')?.getAttribute('data-drop') || null;
      return t && canDropOn(t) ? t : null;
    };
    const show = (x, y) => { setDrag({ nick, kind, w: rect.width, x, y, ox, oy }); setHover(targetAt(x, y)); };
    // 화면 위·아래 끝에 가까이 끌면 자동으로 스크롤 (대기석 ↔ 팀 구성이 한 화면에 안 보일 때)
    let raf = 0;
    const edge = () => {
      if (dragging) {
        const zone = Math.min(90, window.innerHeight * 0.15), y = last.y;
        const v = y < zone ? -Math.ceil((zone - y) / zone * 16) : y > window.innerHeight - zone ? Math.ceil((y - (window.innerHeight - zone)) / zone * 16) : 0;
        if (v) { window.scrollBy(0, v); setHover(targetAt(last.x, last.y)); }
      }
      raf = requestAnimationFrame(edge);
    };
    raf = requestAnimationFrame(edge);
    const timer = touch ? setTimeout(() => { armed = true; dragging = true; navigator.vibrate?.(12); show(last.x, last.y); }, 300) : null;
    const blockScroll = (ev) => { if (dragging) ev.preventDefault(); };
    const cleanup = () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('touchmove', blockScroll);
    };
    const cancel = () => { cleanup(); setDrag(null); setHover(null); }; // 스크롤로 넘어간 경우
    const move = (ev) => {
      last = { x: ev.clientX, y: ev.clientY };
      if (!armed) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) cancel(); return; }
      if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      dragging = true;
      ev.preventDefault();
      show(ev.clientX, ev.clientY);
    };
    const up = (ev) => {
      cleanup();
      if (dragging) {
        const t = targetAt(ev.clientX, ev.clientY);
        if (t) dropTo(nick, t);
        setSelected(null);
      } else {
        const cur = selectedRef.current;
        const slotOfThis = findSlot(slotsRef.current, nick);
        if (cur && cur.nick !== nick && slotOfThis) { dropTo(cur.nick, `${slotOfThis[0]}-${slotOfThis[1]}`); setSelected(null); }
        else setSelected(cur?.nick === nick ? null : { nick });
      }
      setDrag(null); setHover(null);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', blockScroll, { passive: false });
  };
  const tapTarget = (target) => { if (selected) { dropTo(selected.nick, target); setSelected(null); } };
  const toggleLock = (nick) => setLocked((l) => (l.includes(nick) ? l.filter((n) => n !== nick) : [...l, nick]));

  const clearBoard = () => { remember(); setSlots(emptySlots()); setLocked([]); setSelected(null); setPopKey((k) => k + 1); };
  const SWAP_MS = 520;
  const swapSides = () => {
    if (swapPhase !== 'idle') return;
    remember();
    setSelected(null);
    setSwapPhase('moving');
    setTimeout(() => {
      setSlots((s) => ({ blue: s.red, red: s.blue }));
      setSwapPhase('reset'); // 자리 바꾼 직전 위치에서 움직임 없이 제자리로
      requestAnimationFrame(() => requestAnimationFrame(() => setSwapPhase('idle')));
    }, SWAP_MS);
  };
  // 메인 보드만 PNG로 저장 (하단 버튼 줄은 빼고)
  const boardRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const saveImage = async () => {
    if (!boardRef.current || saving) return;
    setSaving(true);
    try {
      await document.fonts.ready;
      const board = boardRef.current;
      const row = board.querySelector('[data-nocapture]');
      const cutH = row ? row.offsetHeight + 24 : 0; // 버튼 줄 + 위쪽 간격만큼 잘라냄
      const blob = await toBlob(board, {
        width: M ? board.offsetWidth : 1200,
        pixelRatio: M ? 3 : 2,
        height: board.offsetHeight - cutH,
        cacheBust: false,
        filter: (n) => !(n.dataset && n.dataset.nocapture),
        // 챔피언 이미지를 못 불러오면 그 칸만 비우고 나머지는 저장
        imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      });
      if (!blob) throw new Error('이미지 생성 실패');
      const d = new Date();
      const name = `방주팀_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (isMobile && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: '방주 내전 팀 구성' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) {
      console.error(e);
      alert('이미지 저장에 실패했어요. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };
  const addGuest = (g) => {
    remember();
    setGuests((gs) => [...gs, g]);
    setParticipants((ps) => [...ps, g.nick]); // 10명이 넘어도 대기열에 추가 (영역이 아래로 늘어남)
    setGuestOpen(false);
  };
  const isTaken = (name) => Object.keys(profiles).some((n) => n.toLowerCase() === name.toLowerCase());
  const runRandom = () => { remember(); setSlots(randomMatch(participants, slots, locked)); setSelected(null); setPopKey((k) => k + 1); };
  const runBalance = () => { remember(); setSlots(balanceMatch(participants, slots, locked, profiles)); setSelected(null); setPopKey((k) => k + 1); };

  // ── 메인 프레임 칸
  const slot = (team, i, columnEmpty) => {
    const id = `${team}-${i}`;
    const nick = slots[team][i];
    const over = hover === id && drag && drag.nick !== nick;
    if (nick) {
      const isLocked = locked.includes(nick);
      return (
        <div key={id} data-drop={id} style={{ width: 530, height: 120, borderRadius: 16, position: 'relative' }}>
          <PopIn key={`${nick}-${popKey}`} quiet={quietPop} delay={(team === 'red' ? 5 : 0) * 30 + i * 30}
            onPointerDown={isLocked ? undefined : (e) => startPointer(e, nick, 'full')}
          >
            <div className="tb-card" onContextMenu={(e) => e.preventDefault()} style={{ touchAction: 'manipulation', cursor: isLocked ? 'default' : drag ? 'grabbing' : 'grab', borderRadius: 16, opacity: drag?.nick === nick ? 0.35 : 1, outline: selected?.nick === nick ? '2px solid #60a5fa' : 'none', outlineOffset: 2, userSelect: 'none' }}>
              <MemberCard p={profiles[nick]} locked={isLocked} onToggleLock={() => toggleLock(nick)} />
            </div>
          </PopIn>
          <div style={{ position: 'absolute', inset: 0, borderRadius: 16, pointerEvents: 'none', boxShadow: over ? 'inset 0 0 0 2px rgba(96,165,250,0.95)' : 'inset 0 0 0 0 rgba(96,165,250,0)', background: over ? 'rgba(59,130,246,0.18)' : 'transparent', transition: 'background .15s, box-shadow .15s' }} />
        </div>
      );
    }
    const visible = !columnEmpty || over || !!selected;
    return (
      <div key={id} data-drop={id} onClick={() => tapTarget(id)} style={{ width: 530, height: 120, borderRadius: 16, position: 'relative', cursor: selected ? 'pointer' : 'default' }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10,
          opacity: visible ? 1 : 0, transform: visible ? 'scale(1)' : 'scale(0.96)', transition: 'opacity .3s ease, transform .3s ease, background .15s, box-shadow .15s',
          background: over ? 'rgba(59,130,246,0.18)' : 'transparent', boxShadow: over ? 'inset 0 0 0 2px rgba(96,165,250,0.95)' : 'none' }}>
          {!over && <DashedBox radius={16} />}
          <img src={plusIcon} alt="" style={{ width: 24, height: 24, opacity: 0.6 }} />
          <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: -0.5, color: '#fff', opacity: 0.6 }}>{DROP_TEXT}</span>
        </div>
      </div>
    );
  };
  const SIDE_SHIFT = 614; // 블루 열과 레드 열 사이 거리
  const teamColumn = (team) => {
    const columnEmpty = slots[team].every((n) => !n);
    const moving = swapPhase === 'moving';
    return (
      <div style={{ width: 550, padding: '0 10px', boxSizing: 'border-box', position: 'relative', zIndex: moving ? 2 : 'auto',
        transform: moving ? `translateX(${team === 'blue' ? SIDE_SHIFT : -SIDE_SHIFT}px)` : 'none',
        transition: swapPhase === 'moving' ? `transform ${SWAP_MS}ms cubic-bezier(.65,0,.35,1)` : 'none' }}>
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: 10, right: 10, borderRadius: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, pointerEvents: 'none',
          opacity: columnEmpty && !(hover && hover.startsWith(team)) && !selected ? 1 : 0, transition: 'opacity .3s ease' }}>
          <DashedBox radius={24} />
          <img src={plusIcon} alt="" style={{ width: 24, height: 24, opacity: 0.6 }} />
          <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: -0.5, color: '#fff', opacity: 0.6 }}>{DROP_TEXT}</span>
        </div>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10 }}>{[0, 1, 2, 3, 4].map((i) => slot(team, i, columnEmpty))}</div>
      </div>
    );
  };

  // ── 모바일: 라인별 맞대결 줄 (블루 카드 | 라인 아이콘 | 레드 카드)
  const mSlot = (team, i) => {
    const id = `${team}-${i}`;
    const nick = slots[team][i];
    const over = hover === id && drag && drag.nick !== nick;
    const moving = swapPhase === 'moving';
    const shift = { transform: moving ? `translateX(${team === 'blue' ? 'calc(100% + 38px)' : 'calc(-100% - 38px)'})` : 'none', transition: moving ? `transform ${SWAP_MS}ms cubic-bezier(.65,0,.35,1)` : 'none', zIndex: moving ? 2 : 'auto' };
    if (nick) {
      const isLocked = locked.includes(nick);
      return (
        <div key={id} data-drop={id} style={{ flex: 1, minWidth: 0, borderRadius: 12, position: 'relative', ...shift }}>
          <PopIn key={`${nick}-${popKey}`} quiet={quietPop} delay={(team === 'red' ? 5 : 0) * 30 + i * 30} onPointerDown={isLocked ? undefined : (e) => startPointer(e, nick, 'compact')}>
            <div className="tb-card" onContextMenu={(e) => e.preventDefault()} style={{ touchAction: 'manipulation', borderRadius: 12, opacity: drag?.nick === nick ? 0.35 : 1, outline: selected?.nick === nick ? '2px solid #60a5fa' : 'none', outlineOffset: 2 }}>
              <MobileCard p={profiles[nick]} locked={isLocked} onToggleLock={() => toggleLock(nick)} />
            </div>
          </PopIn>
          <div style={{ position: 'absolute', inset: 0, borderRadius: 12, pointerEvents: 'none', boxShadow: over ? 'inset 0 0 0 2px rgba(96,165,250,0.95)' : 'none', background: over ? 'rgba(59,130,246,0.18)' : 'transparent' }} />
        </div>
      );
    }
    return (
      <div key={id} data-drop={id} onClick={() => tapTarget(id)} style={{ flex: 1, minWidth: 0, height: 86, borderRadius: 12, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
        background: over ? 'rgba(59,130,246,0.18)' : 'transparent', boxShadow: over ? 'inset 0 0 0 2px rgba(96,165,250,0.95)' : 'none', ...shift }}>
        {!over && <DashedBox radius={12} />}
        <span style={{ fontSize: 18, color: '#fff', opacity: 0.6, lineHeight: 1 }}>+</span>
        <span style={{ fontSize: 11, fontWeight: 500, letterSpacing: -0.5, color: '#fff', opacity: 0.6 }}>끌어와서 배치</span>
      </div>
    );
  };

  const smallBtn = { height: 39, padding: '10px 24px', borderRadius: 12, border: 'none', background: C.btn, color: '#fff', fontSize: 16, fontWeight: 500, letterSpacing: -0.5, cursor: 'pointer', boxSizing: 'border-box', whiteSpace: 'nowrap' };
  const bigBtn = { height: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 24px 10px 20px', borderRadius: 12, border: 'none', background: C.btn, color: '#fff', fontSize: 16, fontWeight: 500, letterSpacing: -0.5, boxSizing: 'border-box', whiteSpace: 'nowrap' };
  if (M) {
    Object.assign(smallBtn, { height: 34, padding: '8px 12px', borderRadius: 10, fontSize: 13 });
    Object.assign(bigBtn, { height: 40, padding: '0 10px', borderRadius: 10, fontSize: 14, gap: 6, justifyContent: 'center', width: '100%' });
  }
  const iconSz = M ? 20 : 24;
  const noPlayers = participants.length === 0;
  const { list: champList } = useChampions(true);
  const champName = (id) => champList?.find((c) => c.id.toLowerCase() === String(id).toLowerCase())?.name || id;
  const teamOf = (n) => (slots.blue.includes(n) ? 'blue' : slots.red.includes(n) ? 'red' : null);
  const closePicker = () => setPickerOpen(false);
  const closeGuest = () => setGuestOpen(false);

  return (
    <div ref={rootRef} className="tb-font" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: M ? 20 : 24, fontFamily: FONT }}>
      <style>{CSS}</style>

      {/* 1. 배치 대기 (피그마 '인원 선택 전' / '인원 선택 후') */}
      <div style={{ zoom: fit }}>
        <section data-drop="pool" onClick={(e) => { if (e.target === e.currentTarget) tapTarget('pool'); }}
          style={{ width: M ? '100%' : 1200, minHeight: M ? (noPlayers ? 320 : 0) : 500, boxSizing: 'border-box', margin: '0 auto', background: '#1f2937', borderRadius: M ? 16 : 24, padding: M ? '16px 12px' : noPlayers ? 24 : '24px 20px', display: 'flex', flexDirection: 'column', gap: M ? 16 : 24,
            boxShadow: hover === 'pool' ? 'inset 0 0 0 2px rgba(96,165,250,0.95)' : 'inset 0 0 0 2px #374151', transition: 'box-shadow .15s' }}>
          <div style={{ textAlign: 'center', fontSize: M ? 22 : 36, fontWeight: 700, color: '#fff', lineHeight: M ? '28px' : '43px' }}>배치대기 ({participants.length}/{MAX_PLAYERS})</div>
          <div style={{ display: 'flex', gap: M ? 6 : 8, alignItems: 'center' }}>
            <button className="tb-btn" style={{ ...smallBtn, opacity: noPlayers ? 0.45 : 1, cursor: noPlayers ? 'default' : 'pointer' }} disabled={noPlayers} onClick={runRandom}>랜덤매치</button>
            <button className="tb-btn" style={{ ...smallBtn, opacity: noPlayers ? 0.45 : 1, cursor: noPlayers ? 'default' : 'pointer' }} disabled={noPlayers} onClick={runBalance} title="두 팀 승률이 50:50에 가깝게 자동으로 나눠요">매튜렁</button>
            <button className="tb-btn" onClick={() => setGuestOpen(true)} style={{ ...smallBtn, marginLeft: 'auto' }}>게스트+</button>
            {!noPlayers && (
              <button className="tb-btn" onClick={() => setPickerOpen(true)} style={smallBtn}>참가자 수정</button>
            )}
          </div>

          {noPlayers ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: M ? 16 : 24, paddingBottom: M ? 8 : 24 }}>
              <img src={questionIcon} alt="" style={{ width: M ? 88 : 120, height: M ? 88 : 120 }} />
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: M ? 16 : 24 }}>
                <div style={{ fontSize: M ? 18 : 22, fontWeight: 700, letterSpacing: -0.5, color: '#fff' }}>아직 참가자가 없습니다</div>
                <button className="tb-btn" onClick={() => setPickerOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 24px', borderRadius: 16, border: 'none', background: C.btn, color: '#fff', fontSize: 12, fontWeight: 500, letterSpacing: -0.5, cursor: 'pointer' }}>
                  <img src={plusIcon} alt="" style={{ width: 16, height: 16 }} />오늘의 참가자 고르기
                </button>
              </div>
            </div>
          ) : !pool.length ? (
            <div onClick={() => tapTarget('pool')} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: M ? '20px 0 24px' : '0 0 24px', color: '#6b7280', fontSize: M ? 16 : 20, fontWeight: 600, letterSpacing: -0.5, cursor: selected ? 'pointer' : 'default' }}>
              모든 참가자가 배치됐어요
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: M ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)', gap: M ? 8 : 12 }}>
              {pool.map((n, i) => (
                <PopIn key={`${n}-${popKey}`} delay={i * 35}>
                  <div className="tb-card" onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => startPointer(e, n, 'mini')}
                    style={{ touchAction: 'manipulation', cursor: drag ? 'grabbing' : 'grab', borderRadius: 16, opacity: drag?.nick === n ? 0.35 : 1, outline: selected?.nick === n ? '2px solid #60a5fa' : 'none', outlineOffset: 2, userSelect: 'none' }}>
                    <MiniCard p={profiles[n]} />
                  </div>
                </PopIn>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 2. 메인 프레임 (피그마 teambuild) */}
      <div style={{ zoom: fit }}>
        <div ref={boardRef} style={{ width: M ? '100%' : 1200, boxSizing: 'border-box', margin: '0 auto', background: 'linear-gradient(180deg, #1f2937 0%, #0a1424 100%)', boxShadow: 'inset 0 0 0 2px #374151', borderRadius: M ? 16 : 24, padding: M ? '16px 10px' : '24px 18px', display: 'flex', flexDirection: 'column', gap: M ? 10 : 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
            <div style={{ flex: 1, textAlign: 'center', padding: M ? 4 : 10, fontSize: M ? 18 : 22, fontWeight: 700, color: '#60a5fa' }}>블루팀</div>
            <div style={{ width: M ? 40 : 59, textAlign: 'center', fontSize: M ? 24 : 36, fontWeight: 700, color: '#c8aa6e', lineHeight: M ? '30px' : '43px' }}>vs</div>
            <div style={{ flex: 1, textAlign: 'center', padding: M ? 4 : 10, fontSize: M ? 18 : 22, fontWeight: 700, color: '#f87171' }}>레드팀</div>
          </div>
          {M ? LANES.map((l, i) => (
            <div key={l} style={{ display: 'flex', alignItems: 'stretch', gap: 4 }}>
              {mSlot('blue', i)}
              <div style={{ width: 30, flexShrink: 0, boxSizing: 'border-box', background: '#111f32', boxShadow: 'inset 0 0 0 1px #374151', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1 }}>
                <img src={LANE_ICON[l]} alt={LANE_LABEL[l]} style={{ width: 22, height: 22 }} />
              </div>
              {mSlot('red', i)}
            </div>
          )) : (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            {teamColumn('blue')}
            <div style={{ width: 64, height: 640, boxSizing: 'border-box', background: '#111f32', boxShadow: 'inset 0 0 0 1px #374151', borderRadius: 12, padding: '40px 10px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center' }}>
              {LANES.map((l, i) => (
                <div key={l} style={{ display: 'contents' }}>
                  <img src={LANE_ICON[l]} alt={LANE_LABEL[l]} title={LANE_LABEL[l]} style={{ width: 40, height: 40 }} />
                  {i < 4 && <div style={{ width: 26, height: 4, background: '#374151', borderRadius: 2 }} />}
                </div>
              ))}
            </div>
            {teamColumn('red')}
          </div>
          )}
          {M ? (
            <div data-nocapture="1" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button className="tb-btn" onClick={undo} disabled={!history.length || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: history.length ? 1 : 0.45 }}><img src={undoIcon} alt="" style={{ width: iconSz, height: iconSz }} />되돌리기</button>
              <button className="tb-btn" onClick={clearBoard} disabled={!placed.size || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: placed.size ? 1 : 0.45 }}><img src={deleteIcon} alt="" style={{ width: iconSz, height: iconSz }} />전체비우기</button>
              <button className="tb-btn" onClick={swapSides} disabled={!placed.size || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: placed.size ? 1 : 0.45 }}><img src={exchangeIcon} alt="" style={{ width: iconSz, height: iconSz }} />진영 바꾸기</button>
              <button className="tb-btn" onClick={saveImage} disabled={saving || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: saving ? 0.6 : 1 }}><img src={downloadIcon} alt="" style={{ width: iconSz, height: iconSz }} />{saving ? '저장 중…' : '사진으로 저장'}</button>
            </div>
          ) : (
          <div data-nocapture="1" style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', padding: '0 10px' }}>
            <div>
              <button className="tb-btn" onClick={undo} disabled={!history.length || swapPhase !== 'idle'} title="이전 팀 구성으로 되돌리기" style={{ ...bigBtn, opacity: history.length ? 1 : 0.45, cursor: history.length ? 'pointer' : 'default' }}>
                <img src={undoIcon} alt="" style={{ width: 24, height: 24 }} />되돌리기
              </button>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
            <button className="tb-btn" onClick={clearBoard} disabled={!placed.size || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: placed.size ? 1 : 0.45, cursor: placed.size ? 'pointer' : 'default' }}>
              <img src={deleteIcon} alt="" style={{ width: 24, height: 24 }} />전체비우기
            </button>
            <button className="tb-btn" onClick={swapSides} disabled={!placed.size || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: placed.size ? 1 : 0.45, cursor: placed.size ? 'pointer' : 'default' }}>
              <img src={exchangeIcon} alt="" style={{ width: 24, height: 24 }} />진영 바꾸기
            </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="tb-btn" onClick={saveImage} disabled={saving || swapPhase !== 'idle'} style={{ ...bigBtn, opacity: saving ? 0.6 : 1, cursor: saving ? 'default' : 'pointer' }}>
                <img src={downloadIcon} alt="" style={{ width: 24, height: 24 }} />{saving ? '저장 중…' : '사진으로 저장'}
              </button>
            </div>
          </div>
          )}
        </div>
      </div>

      {/* 3. 데이터 섹션 (피그마 '오늘의 칭호' / '오늘의 관계') */}
      <div style={{ zoom: fit }}>
        <TodayTitles allStats={allStats} seasonStats={seasonStats} participants={participants.filter((n) => !profiles[n]?.guest)} teamOf={teamOf} mobile={M} />
      </div>
      <div style={{ zoom: fit }}>
        <TodayRelations allStats={allStats} slots={slots} profiles={profiles} champName={champName} laneIcons={LANE_ICON} mobile={M} />
      </div>

      <PickerOverlay open={pickerOpen} everyone={everyone} initial={participants} onConfirm={confirmPlayers} onClose={closePicker} mobile={M} />
      <GuestOverlay open={guestOpen} onClose={closeGuest} onAdd={addGuest} isTaken={isTaken} />

      {/* 드래그 중 따라다니는 카드 */}
      {drag && (
        <div style={{ position: 'fixed', left: drag.x - drag.ox, top: drag.y - drag.oy, pointerEvents: 'none', zIndex: 1000, fontFamily: FONT }}>
          <div style={{ zoom: fit, width: drag.kind !== 'full' ? drag.w / fit : undefined, transform: 'rotate(1.5deg) scale(1.02)', transformOrigin: '0 0', boxShadow: '0 20px 40px rgba(0,0,0,0.5)', borderRadius: 16, opacity: 0.95 }}>
            {drag.kind === 'compact' ? <MobileCard p={profiles[drag.nick]} locked={false} /> : drag.kind === 'mini' ? <MiniCard p={profiles[drag.nick]} /> : <MemberCard p={profiles[drag.nick]} locked={false} onToggleLock={() => {}} />}
          </div>
        </div>
      )}
    </div>
  );
}
