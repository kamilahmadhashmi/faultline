import { memo, useMemo, useState } from 'react';
import { FAILURE_PLAYBOOKS, type FailurePlaybook } from '../sim/playbooks';
import { PRESETS, type Preset } from '../sim/presets';

export interface PlaybookLabProps {
  mode: 'playbooks' | 'blueprints';
  activePresetId: string;
  onLoadPreset: (preset: Preset) => void;
}

const DOMAINS: readonly ('all' | FailurePlaybook['domain'])[] = [
  'all',
  'resilience',
  'caching',
  'scaling',
  'data',
];

/**
 * Failure Playbooks & Blueprints Gallery with real one-click Engine loading.
 */
export const PlaybookLab = memo(function PlaybookLab({
  mode,
  activePresetId,
  onLoadPreset,
}: PlaybookLabProps) {
  const [domain, setDomain] = useState<'all' | FailurePlaybook['domain']>('all');
  const [query, setQuery] = useState('');

  const presetMap = useMemo(
    () => new Map(PRESETS.map((p) => [p.id, p])),
    [],
  );

  const playbooks = useMemo(
    () =>
      domain === 'all'
        ? FAILURE_PLAYBOOKS
        : FAILURE_PLAYBOOKS.filter((pb) => pb.domain === domain),
    [domain],
  );

  const blueprints = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PRESETS;
    return PRESETS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q),
    );
  }, [query]);

  if (mode === 'blueprints') {
    return (
      <div className="fl-subview">
        <header className="fl-subview-head">
          <div>
            <span className="fl-eyebrow">SYSTEM BLUEPRINTS ({PRESETS.length})</span>
            <h2 className="fl-subview-title">Load any topology into the live kernel</h2>
            <p className="fl-subview-desc">
              Every blueprint runs directly on the deterministic discrete-event engine with zero mocked metrics.
            </p>
          </div>
          <input
            type="search"
            className="fl-search"
            placeholder="Filter blueprints..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter blueprints"
          />
        </header>

        <div className="fl-card-grid">
          {blueprints.map((p) => {
            const active = p.id === activePresetId;
            return (
              <article
                key={p.id}
                className={`fl-bp-card${active ? ' is-active' : ''}`}
              >
                <div className="fl-bp-top">
                  <span className="fl-eyebrow fl-mono">
                    {p.topology.nodes.length} NODES · {p.topology.edges.length} LINKS
                  </span>
                  {active ? <span className="fl-badge is-ok">ACTIVE</span> : null}
                </div>
                <h3 className="fl-bp-title">{p.name}</h3>
                <p className="fl-bp-tag">{p.tagline}</p>
                <button
                  type="button"
                  className={`fl-btn fl-tactile${active ? '' : ' is-warn'}`}
                  onClick={() => onLoadPreset(p)}
                >
                  {active ? 'Open on Stage' : 'Load Blueprint'}
                </button>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="fl-subview">
      <header className="fl-subview-head">
        <div>
          <span className="fl-eyebrow">FRACTURE PLAYBOOKS</span>
          <h2 className="fl-subview-title">Hypothesis-driven chaos experiments</h2>
          <p className="fl-subview-desc">
            Select a failure mode, launch its topology straight into the Stage, and verify your mitigation in Chaos Diff.
          </p>
        </div>
        <div className="fl-chip-row">
          {DOMAINS.map((d) => (
            <button
              key={d}
              type="button"
              className={`fl-chip fl-tactile${domain === d ? ' is-active' : ''}`}
              aria-pressed={domain === d}
              onClick={() => setDomain(d)}
            >
              {d.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <div className="fl-card-grid">
        {playbooks.map((pb) => {
          const preset = presetMap.get(pb.presetId);
          return (
            <article key={pb.id} className="fl-bp-card">
              <div className="fl-bp-top">
                <span className="fl-eyebrow">{pb.domain.toUpperCase()}</span>
                <span
                  className={`fl-badge ${pb.severity === 'critical' ? 'is-bad' : 'is-warn'}`}
                >
                  {pb.severity.toUpperCase()}
                </span>
              </div>
              <h3 className="fl-bp-title">{pb.title}</h3>
              <p className="fl-bp-desc"><strong>Hypothesis:</strong> {pb.hypothesis}</p>
              <p className="fl-bp-desc"><strong>Mechanism:</strong> {pb.mechanism}</p>
              <p className="fl-bp-desc"><strong>Target:</strong> {pb.successMetric}</p>
              {preset ? (
                <button
                  type="button"
                  className="fl-btn is-warn fl-tactile"
                  onClick={() => onLoadPreset(preset)}
                >
                  Launch {preset.name}
                </button>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
});
