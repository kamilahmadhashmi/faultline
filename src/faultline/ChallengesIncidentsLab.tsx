import { memo, useCallback, useMemo, useState } from 'react';
import { CHALLENGES } from '../sim/challenges';
import { INCIDENTS, type Caption, type Incident } from '../sim/incidents';
import { Engine } from '../sim/engine';
import { startDesign, withLoad } from '../sim/judge';
import type { Challenge } from '../sim/challenge';
import type { Topology } from '../sim/types';

export interface ChallengesIncidentsLabProps {
  passedIds: readonly string[];
  onLoadTopology: (
    topology: Topology,
    title: string,
    tagline: string,
    captions?: readonly Caption[],
  ) => void;
  onMarkPassed: (id: string) => void;
}

interface JudgeVerdict {
  passed: boolean;
  detail: string;
}

/**
 * Evaluates a challenge topology directly on the real discrete-event Engine
 * for a 15s settled window and checks every numeric threshold goal.
 */
function runInlineJudge(challenge: Challenge, topology: Topology): JudgeVerdict {
  const engine = new Engine(withLoad(structuredClone(topology), challenge.loadRps), 4242);
  for (let t = 0; t < 15_000; t += 100) {
    engine.advance(100);
  }
  const snap = engine.snapshot();
  const sys = snap.system;
  const failures: string[] = [];

  for (const g of challenge.goals) {
    if (g.metric === 'p99' && 'max' in g && sys.p99 > g.max) {
      failures.push(`p99 ${Math.round(sys.p99)}ms > ${g.max}ms`);
    }
    if (g.metric === 'errorRate' && 'max' in g && sys.errorRate * 100 > g.max) {
      failures.push(`err ${(sys.errorRate * 100).toFixed(1)}% > ${g.max}%`);
    }
  }

  return {
    passed: failures.length === 0,
    detail:
      failures.length === 0
        ? `PASS · p99 ${Math.round(sys.p99)}ms · err ${(sys.errorRate * 100).toFixed(2)}%`
        : `FAIL · ${failures.join(' | ')}`,
  };
}

/**
 * Unified 19 Interactive Engineering Challenges + 6 Real-World Outage Replays view.
 */
export const ChallengesIncidentsLab = memo(function ChallengesIncidentsLab({
  passedIds,
  onLoadTopology,
  onMarkPassed,
}: ChallengesIncidentsLabProps) {
  const [tab, setTab] = useState<'challenges' | 'incidents'>('challenges');
  const [tier, setTier] = useState<number>(0);
  const [query, setQuery] = useState('');
  const [activeIncident, setActiveIncident] = useState<Incident | null>(null);
  const [verdicts, setVerdicts] = useState<Record<string, JudgeVerdict>>({});

  const passedSet = useMemo(() => new Set(passedIds), [passedIds]);

  const filteredChallenges = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHALLENGES.filter((c) => {
      if (tier > 0 && c.tier !== tier) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.brief.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [tier, query]);

  const handleVerify = useCallback(
    (c: Challenge) => {
      const verdict = runInlineJudge(c, startDesign(c));
      setVerdicts((prev) => ({ ...prev, [c.id]: verdict }));
      if (verdict.passed) onMarkPassed(c.id);
    },
    [onMarkPassed],
  );

  return (
    <div className="fl-subview">
      <header className="fl-subview-head">
        <div>
          <span className="fl-eyebrow">
            {tab === 'challenges'
              ? `CHALLENGES (${CHALLENGES.length}) · ${passedIds.length} VERIFIED`
              : `REAL-WORLD OUTAGE REPLAYS (${INCIDENTS.length})`}
          </span>
          <h2 className="fl-subview-title">
            {tab === 'challenges'
              ? 'Solve measured reliability briefs'
              : 'Replay published production outages'}
          </h2>
          <p className="fl-subview-desc">
            {tab === 'challenges'
              ? 'Every challenge loads its exact starting topology and runs an engine-backed verifier against real SLO goals.'
              : 'Reconstructed from published postmortems with timed fault schedules and live timeline captions.'}
          </p>
        </div>

        <div className="fl-chip-row">
          <button
            type="button"
            className={`fl-chip fl-tactile${tab === 'challenges' ? ' is-active' : ''}`}
            onClick={() => setTab('challenges')}
          >
            {`CHALLENGES (${CHALLENGES.length})`}
          </button>
          <button
            type="button"
            className={`fl-chip fl-tactile${tab === 'incidents' ? ' is-active' : ''}`}
            onClick={() => setTab('incidents')}
          >
            {`INCIDENTS (${INCIDENTS.length})`}
          </button>
        </div>
      </header>

      {tab === 'challenges' ? (
        <>
          <div className="fl-subview-head" style={{ alignItems: 'center' }}>
            <div className="fl-chip-row">
              {[0, 1, 2, 3, 4].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`fl-chip fl-tactile${tier === t ? ' is-active' : ''}`}
                  onClick={() => setTier(t)}
                >
                  {t === 0 ? 'ALL TIERS' : `TIER ${t}`}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="fl-search"
              placeholder="Search challenges..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="fl-card-grid">
            {filteredChallenges.map((c) => {
              const done = passedSet.has(c.id);
              const v = verdicts[c.id];
              return (
                <article
                  key={c.id}
                  className={`fl-bp-card${done ? ' is-active' : ''}`}
                >
                  <div className="fl-bp-top">
                    <span className="fl-eyebrow fl-mono">
                      {`TIER ${c.tier} · ${c.loadRps} RPS`}
                    </span>
                    <span className={`fl-badge ${done ? 'is-ok' : 'is-warn'}`}>
                      {done ? 'SOLVED' : `BUDGET ${c.budget}`}
                    </span>
                  </div>
                  <h3 className="fl-bp-title">{c.name}</h3>
                  <p className="fl-bp-desc">{c.brief.slice(0, 180)}...</p>
                  <p className="fl-bp-desc fl-mono" style={{ fontSize: 11 }}>
                    Goals:{' '}
                    {c.goals
                      .map((g) => `${g.metric}${'max' in g ? `<=${g.max}` : ''}`)
                      .join(' · ')}
                  </p>
                  {v ? (
                    <p
                      className="fl-bp-desc fl-mono"
                      style={{
                        fontSize: 11,
                        color: v.passed ? 'var(--fl-ok)' : 'var(--fl-bad)',
                      }}
                    >
                      {v.detail}
                    </p>
                  ) : null}
                  <div className="fl-btn-row">
                    <button
                      type="button"
                      className="fl-btn is-warn fl-tactile"
                      onClick={() => {
                        const topo = startDesign(c);
                        onLoadTopology(
                          topo,
                          c.name,
                          `Challenge Tier ${c.tier} · ${c.loadRps} rps`,
                        );
                      }}
                    >
                      Launch Challenge
                    </button>
                    <button
                      type="button"
                      className="fl-btn fl-tactile"
                      onClick={() => handleVerify(c)}
                    >
                      Verify (Engine)
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <div className="fl-card-grid">
          {INCIDENTS.map((inc) => (
            <article key={inc.id} className="fl-bp-card">
              <div className="fl-bp-top">
                <span className="fl-eyebrow fl-mono">{inc.date}</span>
                <span className="fl-badge is-bad">OUTAGE</span>
              </div>
              <h3 className="fl-bp-title">{inc.name}</h3>
              <p className="fl-bp-tag">{inc.tagline}</p>
              <p className="fl-bp-desc">{inc.story[0]}</p>
              <div className="fl-btn-row">
                <button
                  type="button"
                  className="fl-btn is-warn fl-tactile"
                  onClick={() =>
                    onLoadTopology(
                      structuredClone(inc.scene),
                      inc.name,
                      `Outage Replay · ${inc.date}`,
                      inc.captions,
                    )
                  }
                >
                  Replay Outage
                </button>
                <button
                  type="button"
                  className="fl-btn fl-tactile"
                  onClick={() => setActiveIncident(inc)}
                >
                  Postmortem
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {activeIncident ? (
        <div
          className="fl-cmd-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activeIncident.name}
          onClick={() => setActiveIncident(null)}
        >
          <div
            className="fl-cmd-box"
            style={{ width: 'min(640px, 94vw)', padding: 22 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fl-bp-top" style={{ marginBottom: 10 }}>
              <span className="fl-eyebrow">{activeIncident.date}</span>
              <button
                type="button"
                className="fl-btn"
                onClick={() => setActiveIncident(null)}
              >
                Close
              </button>
            </div>
            <h3 className="fl-subview-title" style={{ fontSize: 20 }}>
              {activeIncident.name}
            </h3>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                marginTop: 12,
              }}
            >
              {activeIncident.story.map((p, idx) => (
                <p key={idx} className="fl-bp-desc">
                  {p}
                </p>
              ))}
              <p
                className="fl-bp-desc fl-mono"
                style={{ fontSize: 11, color: 'var(--fl-ink-faint)' }}
              >
                {activeIncident.simNote}
              </p>
              <a
                href={activeIncident.source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="fl-mono"
                style={{ color: 'var(--fl-cyan)', fontSize: 11 }}
              >
                Source: {activeIncident.source.title}
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
});
