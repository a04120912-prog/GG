// 메인 프레임 아래 데이터 섹션 (피그마 '오늘의 칭호' / '오늘의 관계')
// 예측 없이, 이미 저장된 경기 기록을 그대로 세어서 보여 줌
import { useMemo, useState } from 'react';
import icKill from './assets/ic-kill.svg';
import icDamage from './assets/ic-damage.svg';
import icShield from './assets/ic-shield.svg';
import icTank from './assets/ic-tank.svg';
import icEye from './assets/ic-eye.svg';
import icTarget from './assets/ic-target.svg';
import icWard from './assets/ic-ward.svg';
import icFlame from './assets/ic-flame.svg';
import icUsers from './assets/ic-users.svg';
import icBan from './assets/ic-ban.svg';
import icSwords from './assets/ic-swords.svg';

const LANES = ['TOP', 'JNG', 'MID', 'ADC', 'SUP'];
const MIN_GAMES = 5; // 칭호는 이 판수 이상인 사람만

const GOLD = '#c8aa6e';
const BLUE = '#60a5fa';
const RED = '#f87171';
const SUB = 'rgba(255,255,255,0.7)';

const num = (v) => Number(v || 0);
const isTrue = (v) => v === true || v === 'true' || v === 1 || v === '1';
const normLane = (raw) => {
  const u = String(raw || '').toUpperCase().trim();
  return { JUNGLE: 'JNG', BOT: 'ADC', BOTTOM: 'ADC', SUPPORT: 'SUP', UTILITY: 'SUP', MIDDLE: 'MID' }[u] || u;
};
const sideOf = (s) => String(s.side || '').trim().toLowerCase();
const winOf = (s) => String(s.matches?.win_team || '').trim().toLowerCase();
const champImg = (id) => `https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/${id.charAt(0).toUpperCase() + id.slice(1)}_0.jpg`;
const comma = (n) => Math.round(n).toLocaleString('ko-KR');

// ── 공통 조각
const panelM = { width: '100%', boxSizing: 'border-box', background: '#1f2937', boxShadow: 'inset 0 0 0 2px #374151', borderRadius: 16, padding: '16px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 };
const panel = { width: 1200, boxSizing: 'border-box', margin: '0 auto', background: '#1f2937', boxShadow: 'inset 0 0 0 2px #374151', borderRadius: 24, padding: '24px 24px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 };
function Head({ title, caption, m }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: m ? 6 : 8, textAlign: 'center' }}>
      <div style={{ fontSize: m ? 22 : 36, fontWeight: 700, color: '#fff', lineHeight: m ? '28px' : '43px', letterSpacing: -0.5 }}>{title}</div>
      <div style={{ fontSize: m ? 12 : 14, fontWeight: 500, color: '#9ca3af', letterSpacing: -0.5 }}>{caption}</div>
    </div>
  );
}
const IconCircle = ({ src, size, icon }) => (
  <div style={{ width: size, height: size, flexShrink: 0, boxSizing: 'border-box', borderRadius: '50%', background: '#111f32', boxShadow: 'inset 0 0 0 1.5px rgba(200,170,110,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <img src={src} alt="" style={{ width: icon, height: icon }} />
  </div>
);
const Nick = ({ name, team, size = 14, max }) => {
  const col = team === 'blue' ? BLUE : team === 'red' ? RED : '#9ca3af';
  return (
    <span style={{ alignItems: 'center', padding: size <= 12 ? '5px 10px' : '6px 12px', borderRadius: 12, background: '#111f32', boxShadow: `inset 0 0 0 1px ${col}99`, color: col, fontSize: size, fontWeight: 700, letterSpacing: -0.5, whiteSpace: 'nowrap', maxWidth: max, overflow: max ? 'hidden' : undefined, textOverflow: max ? 'ellipsis' : undefined, display: max ? 'inline-block' : 'inline-flex', boxSizing: 'border-box', lineHeight: max ? '17px' : undefined }} title={'#' + name}>#{name}</span>
  );
};
const WL = ({ w, l, s }) => (
  <>
    <span style={{ boxSizing: 'border-box', minWidth: s ? 34 : 40, height: s ? 22 : 28, padding: s ? '0 6px' : '0 8px', fontSize: s ? 11 : 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, background: '#125484', boxShadow: 'inset 0 0 0 1px #84c0f6', color: '#84c0f6', fontWeight: 600, letterSpacing: -0.5 }}>{w}승</span>
    <span style={{ boxSizing: 'border-box', minWidth: s ? 34 : 40, height: s ? 22 : 28, padding: s ? '0 6px' : '0 8px', fontSize: s ? 11 : 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, background: '#612741', boxShadow: 'inset 0 0 0 1px #f785a2', color: '#f785a2', fontWeight: 600, letterSpacing: -0.5 }}>{l}패</span>
  </>
);
const small = (o = 0.7) => ({ fontSize: 12, fontWeight: 500, letterSpacing: -0.5, color: `rgba(255,255,255,${o})`, whiteSpace: 'nowrap' });
const Empty = ({ children }) => <span style={{ ...small(0.5), fontSize: 13 }}>{children}</span>;

// ───────────────────────── 오늘의 칭호 ─────────────────────────
const TITLES = [
  { key: 'kills', title: '학살자', icon: icKill, pick: 'max', fmt: (v) => `평균 ${v.toFixed(1)}킬` },
  { key: 'damage', title: '딜량왕', icon: icDamage, pick: 'max', fmt: (v) => `평균 ${comma(v)}` },
  { key: 'deaths', title: '불사신', icon: icShield, pick: 'min', fmt: (v) => `평균 ${v.toFixed(1)}데스` },
  { key: 'damage_taken', title: '샌드백', icon: icTank, pick: 'max', fmt: (v) => `받은 피해 ${comma(v)}` },
  { key: 'vision_score', title: '시야 장인', icon: icEye, pick: 'max', fmt: (v) => `시야 점수 ${v.toFixed(1)}` },
  { key: 'first_blood', title: '퍼블 사냥꾼', icon: icTarget, pick: 'max', fmt: (v) => `퍼블 ${Math.round(v * 100)}%` },
  { key: 'control_wards', title: '와드 기부왕', icon: icWard, pick: 'max', fmt: (v) => `제어 와드 ${v.toFixed(1)}` },
];

export function TodayTitles({ allStats, seasonStats, participants, teamOf, mobile: m }) {
  const [page, setPage] = useState(0);
  const winners = useMemo(() => {
    const people = participants.map((nick) => {
      const season = seasonStats.filter((s) => s.nickname === nick);
      const base = season.length ? season : allStats.filter((s) => s.nickname === nick);
      return { nick, base };
    }).filter((p) => p.base.length >= MIN_GAMES);
    return TITLES.map((t) => {
      let best = null;
      for (const p of people) {
        const has = p.base.some((s) => s[t.key] !== undefined && s[t.key] !== null);
        if (!has) continue;
        const v = t.key === 'first_blood'
          ? p.base.filter((s) => isTrue(s.first_blood)).length / p.base.length
          : p.base.reduce((a, s) => a + num(s[t.key]), 0) / p.base.length;
        const better = !best || (t.pick === 'max' ? v > best.v : v < best.v) || (v === best.v && p.base.length > best.games);
        if (better) best = { nick: p.nick, v, games: p.base.length };
      }
      return { ...t, best };
    });
  }, [allStats, seasonStats, participants]);

  return (
    <div style={m ? panelM : panel}>
      <Head m={m} title="오늘의 칭호" caption={m ? `오늘 참가자 기록 중 항목별 1위 · ${MIN_GAMES}판 이상` : `오늘 참가자 기록 중 항목별 1위 · 선택한 시즌 기준 · ${MIN_GAMES}판 이상인 사람만`} />
      <div className={m ? 'tb-noscroll' : undefined}
        onScroll={m ? (e) => { const el = e.currentTarget; const r = el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth); setPage(r < 0.34 ? 0 : r < 0.67 ? 1 : 2); } : undefined}
        style={m ? { width: '100%', display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' } : { display: 'flex', gap: 12 }}>
        {winners.map((t) => {
          const team = t.best ? teamOf(t.best.nick) : null;
          return (
            <div key={t.key} style={{ width: m ? 128 : 154, flexShrink: 0, scrollSnapAlign: 'start', boxSizing: 'border-box', background: '#374151', borderRadius: m ? 12 : 16, padding: m ? '16px 8px' : '20px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: m ? 8 : 10 }}>
              <IconCircle src={t.icon} size={m ? 44 : 52} icon={m ? 22 : 26} />
              <div style={{ fontSize: m ? 16 : 18, fontWeight: 700, color: GOLD, letterSpacing: -0.5 }}>{t.title}</div>
              {t.best ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
                    <span style={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', background: team === 'blue' ? BLUE : team === 'red' ? RED : '#6b7280' }} />
                    <span style={{ fontSize: m ? 13 : 14, fontWeight: 700, color: '#fff', letterSpacing: -0.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>#{t.best.nick}</span>
                  </div>
                  <span style={{ padding: m ? '5px 8px' : '6px 10px', borderRadius: 8, background: '#111f32', fontSize: m ? 11 : 12, fontWeight: 600, color: '#d1d5db', letterSpacing: -0.5, whiteSpace: 'nowrap' }}>{t.fmt(t.best.v)}</span>
                </>
              ) : (
                <span style={{ ...small(0.5), padding: '14px 0' }}>기록 부족</span>
              )}
            </div>
          );
        })}
      </div>
      {m && (
        <div style={{ display: 'flex', gap: 4 }}>
          {[0, 1, 2].map((i) => <span key={i} style={{ width: page === i ? 16 : 6, height: 6, borderRadius: 3, background: page === i ? GOLD : '#4b5563', transition: 'width .2s' }} />)}
        </div>
      )}
    </div>
  );
}

// ───────────────────────── 오늘의 관계 ─────────────────────────
// 경기별로 누가 어느 진영·라인이었는지 정리
const buildMatches = (allStats) => {
  const m = new Map();
  for (const s of allStats) {
    if (!s.nickname || s.match_id == null) continue;
    if (!m.has(s.match_id)) m.set(s.match_id, { win: winOf(s), players: new Map() });
    m.get(s.match_id).players.set(s.nickname, { side: sideOf(s), lane: normLane(s.lane) });
  }
  return [...m.values()];
};
// 두 사람이 같은 팀/반대 팀으로 뛴 판수와 a 기준 승패
const together = (matches, a, b, sameTeam, lane) => {
  let g = 0, w = 0;
  for (const m of matches) {
    const pa = m.players.get(a), pb = m.players.get(b);
    if (!pa || !pb || !pa.side || !pb.side) continue;
    if ((pa.side === pb.side) !== sameTeam) continue;
    if (lane && (pa.lane !== lane || pb.lane !== lane)) continue;
    g += 1;
    if (m.win && pa.side === m.win) w += 1;
  }
  return { g, w, l: g - w };
};

function RelCard({ icon, title, sub, children, grow, m }) {
  return (
    <div style={{ flex: grow ? 1 : undefined, minWidth: 0, boxSizing: 'border-box', background: '#374151', borderRadius: m ? 12 : 16, padding: m ? 14 : '20px 20px 22px', display: 'flex', flexDirection: 'column', gap: m ? 12 : 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: m ? 8 : 10 }}>
        <IconCircle src={icon} size={m ? 32 : 36} icon={m ? 18 : 20} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, textAlign: 'left' }}>
          <span style={{ fontSize: m ? 16 : 18, fontWeight: 700, color: GOLD, letterSpacing: -0.5 }}>{title}</span>
          <span style={{ ...small(), fontSize: m ? 11 : 12 }}>{sub}</span>
        </div>
      </div>
      {children}
    </div>
  );
}
const InnerBox = ({ children, alignLeft, m }) => (
  <div style={{ flex: 1, background: '#262f45', borderRadius: m ? 10 : 12, padding: m ? 12 : alignLeft ? '16px 16px' : '16px 8px', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: alignLeft ? 'flex-start' : 'center', gap: m ? 10 : 16, minHeight: m ? 0 : 108, boxSizing: 'border-box' }}>{children}</div>
);
const Row = ({ gap = 10, children }) => <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap, flexWrap: 'nowrap', maxWidth: '100%' }}>{children}</div>;

export function TodayRelations({ allStats, slots, profiles, champName, laneIcons, mobile: m }) {
  const matches = useMemo(() => buildMatches(allStats), [allStats]);
  const placedAny = slots.blue.some(Boolean) || slots.red.some(Boolean);

  const data = useMemo(() => {
    const blue = slots.blue.filter(Boolean), red = slots.red.filter(Boolean);
    const real = (n) => profiles[n] && !profiles[n].guest;
    // 라이벌: 반대 팀끼리 가장 많이 맞붙은 둘
    let rival = null;
    for (const b of blue) for (const r of red) {
      if (!real(b) || !real(r)) continue;
      const t = together(matches, b, r, false);
      if (t.g && (!rival || t.g > rival.g)) rival = { b, r, ...t };
    }
    // 단짝: 팀 안에서 같은 팀으로 가장 많이 뛴 둘
    const duo = (team) => {
      let best = null;
      for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) {
        if (!real(team[i]) || !real(team[j])) continue;
        const t = together(matches, team[i], team[j], true);
        if (t.g && (!best || t.g > best.g)) best = { a: team[i], b: team[j], ...t };
      }
      return best;
    };
    // 밴 전쟁 예고: 양 팀 모스트(상위 3) 겹침
    const holders = (team) => {
      const map = new Map();
      for (const n of team) for (const c of profiles[n]?.champs || []) { const k = c.toLowerCase(); if (!map.has(k)) map.set(k, { id: c, nicks: [] }); map.get(k).nicks.push(n); }
      return map;
    };
    const hb = holders(blue), hr = holders(red);
    const bans = [...hb.keys()].filter((k) => hr.has(k)).map((k) => ({ id: hb.get(k).id, b: hb.get(k).nicks, r: hr.get(k).nicks }))
      .sort((x, y) => y.b.length + y.r.length - (x.b.length + x.r.length)).slice(0, 2);
    // 라인 맞대결
    const lanes = LANES.map((lane, i) => {
      const b = slots.blue[i], r = slots.red[i];
      if (!b || !r) return { lane, b, r };
      if (!real(b) || !real(r)) return { lane, b, r, guest: true };
      return { lane, b, r, ...together(matches, b, r, false, lane) };
    });
    return { rival, duoB: duo(blue), duoR: duo(red), bans, lanes };
  }, [matches, slots, profiles]);

  const LaneIcon = ({ l }) => <img src={laneIcons[l]} alt="" style={{ width: m ? 20 : 28, height: m ? 20 : 28, flexShrink: 0 }} />;
  const ns = m ? 12 : undefined; // 모바일 닉네임 글자 크기

  return (
    <div style={m ? panelM : panel}>
      <Head m={m} title="오늘의 관계" caption="현재 팀 인원들의 과거 기록 · 카드를 옮길 때마다 변경" />
      <div style={{ width: '100%', display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 10 : 12 }}>
        <RelCard icon={icFlame} title="라이벌" m={m} sub="반대 팀 중 가장 많이 맞붙은 두 사람" grow>
          <InnerBox m={m}>
            {data.rival ? (
              <>
                <Row gap={m ? 8 : 10}><Nick name={data.rival.b} team="blue" size={m ? 13 : 14} max={130} /><span style={{ fontSize: m ? 14 : 16, fontWeight: 700, color: GOLD }}>VS</span><Nick name={data.rival.r} team="red" size={m ? 13 : 14} max={130} /></Row>
                <Row gap={m ? 6 : 10}><span style={small()}>맞대결 {data.rival.g}판</span><WL w={data.rival.w} l={data.rival.l} s={m} /><span style={small(0.5)}>(블루 기준)</span></Row>
              </>
            ) : <Empty>{placedAny ? '아직 맞붙은 기록이 없어요' : '양 팀에 카드를 배치하면 보여요'}</Empty>}
          </InnerBox>
        </RelCard>
        <RelCard icon={icUsers} title="단짝" m={m} sub="같은 팀이 된 사람 중 함께 가장 많이 뛴 둘" grow>
          <InnerBox m={m}>
            {data.duoB || data.duoR ? [['blue', data.duoB], ['red', data.duoR]].map(([team, d]) => d && (
              <Row key={team} gap={m ? 4 : 6}><Nick name={d.a} team={team} size={ns || 13} max={m ? 84 : 88} /><span style={{ fontSize: m ? 12 : 14, fontWeight: 700, color: 'rgba(255,255,255,0.6)' }}>+</span><Nick name={d.b} team={team} size={ns || 13} max={m ? 84 : 88} /><span style={small()}>{d.g}판</span><WL w={d.w} l={d.l} s={m} /></Row>
            )) : <Empty>{placedAny ? '함께 뛴 기록이 없어요' : '팀에 카드를 배치하면 보여요'}</Empty>}
          </InnerBox>
        </RelCard>
        <RelCard icon={icBan} title="밴 전쟁 예고" m={m} sub="양 팀 모스트 챔피언이 겹쳐요" grow>
          <InnerBox m={m} alignLeft={data.bans.length > 0}>
            {data.bans.length ? data.bans.map((x) => (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: m ? 28 : 32, height: m ? 28 : 32, flexShrink: 0, borderRadius: '50%', overflow: 'hidden', background: '#431407' }}>
                  <img src={champImg(x.id)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap' }}>{champName(x.id)}</span>
                <div style={{ display: 'flex', gap: 6, minWidth: 0 }}><Nick name={x.b[0]} team="blue" size={12} max={92} /><Nick name={x.r[0]} team="red" size={12} max={92} /></div>
              </div>
            )) : <Empty>{placedAny ? '겹치는 모스트 챔피언이 없어요' : '팀에 카드를 배치하면 보여요'}</Empty>}
          </InnerBox>
        </RelCard>
      </div>
      <div style={{ width: '100%', boxSizing: 'border-box', background: '#374151', borderRadius: m ? 12 : 16, padding: m ? 14 : '20px 20px 22px', display: 'flex', flexDirection: 'column', gap: m ? 12 : 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: m ? 8 : 10 }}>
          <IconCircle src={icSwords} size={m ? 32 : 36} icon={m ? 18 : 20} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, textAlign: 'left' }}>
            <span style={{ fontSize: m ? 16 : 18, fontWeight: 700, color: GOLD, letterSpacing: -0.5 }}>라인 맞대결</span>
            <span style={{ ...small(), fontSize: m ? 11 : 12, whiteSpace: 'normal' }}>같은 라인에 마주 선 두 사람의 과거 맞대결 (블루 기준)</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: m ? 6 : 8 }}>
          {data.lanes.map((x) => (
            <div key={x.lane} style={{ display: 'flex', alignItems: 'center', gap: m ? 6 : 16, padding: m ? 8 : '10px 16px', minHeight: m ? 38 : 51, boxSizing: 'border-box', borderRadius: m ? 10 : 12, background: '#111f32' }}>
              <LaneIcon l={x.lane} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>{x.b ? <Nick name={x.b} team="blue" size={m ? 11 : 14} max={m ? 92 : undefined} /> : <Empty>비어 있음</Empty>}</div>
              <div style={{ width: m ? 100 : 220, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: m ? 3 : 6 }}>
                {!x.b || !x.r ? <Empty>—</Empty>
                  : x.guest ? <Empty>{m ? '게스트' : '게스트 기록 없음'}</Empty>
                  : x.g ? <><span style={{ ...small(), fontSize: m ? 10 : 12 }}>{x.g}판</span><WL w={x.w} l={x.l} s={m} /></>
                  : <span style={{ fontSize: m ? 11 : 13, fontWeight: 600, color: GOLD }}>첫 맞대결</span>}
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex' }}>{x.r ? <Nick name={x.r} team="red" size={m ? 11 : 14} max={m ? 92 : undefined} /> : <Empty>비어 있음</Empty>}</div>
              {!m && <span style={{ width: 28, flexShrink: 0 }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
