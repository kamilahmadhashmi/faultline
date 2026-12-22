import { memo, useEffect, useMemo, useState } from 'react';
import { costDesign, HOURS_PER_MONTH } from '../content/vendors/cost';
import { loadVendor, sizesFor } from '../content/vendors/lookup';
import type { Vendor, VendorId } from '../content/vendors/types';
import type { Topology } from '../sim/types';

export interface EconomicsLabProps {
  topology: Topology;
  blueprintName: string;
}

const VENDORS: readonly VendorId[] = ['aws', 'gcp', 'azure'];

/**
 * Cloud Economics Estimator powered by `src/content/vendors/*`.
 * Compares compute-only monthly & annual estimates across AWS, GCP, and Azure.
 */
export const EconomicsLab = memo(function EconomicsLab({
  topology,
  blueprintName,
}: EconomicsLabProps) {
  const [vendorMap, setVendorMap] = useState<Partial<Record<VendorId, Vendor>>>({});
  const [activeVendor, setActiveVendor] = useState<VendorId>('aws');
  const [sizeOverrides, setSizeOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    let mounted = true;
    void Promise.all(
      VENDORS.map(async (id) => ({ id, vendor: await loadVendor(id) })),
    ).then((entries) => {
      if (!mounted) return;
      const next: Partial<Record<VendorId, Vendor>> = {};
      for (const e of entries) {
        if (e.vendor) next[e.id] = e.vendor;
      }
      setVendorMap(next);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const estimates = useMemo(() => {
    const out: Partial<Record<VendorId, ReturnType<typeof costDesign>>> = {};
    for (const id of VENDORS) {
      const v = vendorMap[id] ?? null;
      if (!v) continue;
      out[id] = costDesign(topology.nodes, v, (node) => {
        const list = sizesFor(node.kind, v);
        if (list.length === 0) return null;
        const chosen = sizeOverrides[`${id}:${node.id}`];
        return list.find((s) => s.name === chosen) ?? list[0] ?? null;
      });
    }
    return out;
  }, [topology.nodes, vendorMap, sizeOverrides]);

  const currentCost = estimates[activeVendor] ?? {
    nodes: [],
    perMonth: 0,
    unpriced: [],
  };
  const currentVendor = vendorMap[activeVendor] ?? null;

  return (
    <div className="fl-subview">
      <header className="fl-subview-head">
        <div>
          <span className="fl-eyebrow">CLOUD ECONOMICS · {HOURS_PER_MONTH} HRS/MO COMPUTE</span>
          <h2 className="fl-subview-title">Estimate {blueprintName} across clouds</h2>
          <p className="fl-subview-desc">
            On-demand compute-only estimates derived from repository vendor rate sheets. Excludes storage, egress, backups, reserved discounts, and free tiers.
          </p>
        </div>

        <div className="fl-chip-row">
          {VENDORS.map((id) => (
            <button
              key={id}
              type="button"
              className={`fl-chip fl-tactile${activeVendor === id ? ' is-active' : ''}`}
              onClick={() => setActiveVendor(id)}
            >
              {id.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <div className="fl-card-grid">
        {VENDORS.map((id) => {
          const c = estimates[id] ?? { nodes: [], perMonth: 0, unpriced: [] };
          return (
            <article
              key={id}
              className={`fl-bp-card${activeVendor === id ? ' is-active' : ''}`}
            >
              <span className="fl-eyebrow">{id.toUpperCase()} ESTIMATE</span>
              <h3 className="fl-subview-title fl-mono" style={{ margin: 0 }}>
                {`$${c.perMonth.toFixed(2)}/mo`}
              </h3>
              <p className="fl-bp-desc fl-mono">
                {`$${(c.perMonth * 12).toFixed(2)} / year · ${c.nodes.length} priced`}
              </p>
            </article>
          );
        })}
      </div>

      <div className="fl-panel">
        <span className="fl-eyebrow">
          {`${activeVendor.toUpperCase()} COMPONENT BREAKDOWN`}
        </span>
        <table className="fl-table">
          <thead>
            <tr>
              <th>Component</th>
              <th>Size</th>
              <th className="r">Fleet</th>
              <th className="r">$/Month</th>
            </tr>
          </thead>
          <tbody>
            {currentCost.nodes.map((nc) => {
              const simNode = topology.nodes.find((n) => n.id === nc.nodeId);
              const list = simNode && currentVendor ? sizesFor(simNode.kind, currentVendor) : [];
              return (
                <tr key={nc.nodeId}>
                  <td>{nc.label}</td>
                  <td>
                    {list.length > 0 ? (
                      <select
                        className="fl-btn"
                        aria-label={`Instance size for ${nc.label}`}
                        value={nc.sizeName}
                        onChange={(e) =>
                          setSizeOverrides((prev) => ({
                            ...prev,
                            [`${activeVendor}:${nc.nodeId}`]: e.target.value,
                          }))
                        }
                      >
                        {list.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      nc.sizeName
                    )}
                  </td>
                  <td className="r">{nc.fleet}</td>
                  <td className="r">{`$${nc.perMonth.toFixed(2)}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {currentCost.unpriced.length > 0 ? (
          <p className="fl-bp-desc" style={{ marginTop: 8 }}>
            Excluded (no mapped compute SKU): {currentCost.unpriced.join(', ')}.
          </p>
        ) : null}
      </div>
    </div>
  );
});
