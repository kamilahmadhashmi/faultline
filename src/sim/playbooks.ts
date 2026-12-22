/**
 * Curated SRE Failure Playbooks mapped to verified upstream preset IDs.
 *
 * Each playbook frames an incident hypothesis, the underlying queueing or
 * resilience mechanism, the exact experiment to run, and the measured
 * target that confirms mitigation.
 */

export interface FailurePlaybook {
  readonly id: string;
  readonly presetId: string;
  readonly title: string;
  readonly domain: 'resilience' | 'caching' | 'scaling' | 'data';
  readonly severity: 'high' | 'critical';
  readonly hypothesis: string;
  readonly mechanism: string;
  readonly experiment: string;
  readonly successMetric: string;
}

export const FAILURE_PLAYBOOKS: readonly FailurePlaybook[] = [
  {
    id: 'pb-retry-storm',
    presetId: 'retry-storm',
    title: 'Retry storm amplification',
    domain: 'resilience',
    severity: 'critical',
    hypothesis:
      'Aggressive retries against an already saturated database multiply offered load until goodput collapses to zero.',
    mechanism:
      'Each failed hop retries k times; across d synchronous hops, load scales multiplicatively while upstream callers time out.',
    experiment:
      'Raise traffic above 1.5x, capture Baseline in Chaos Diff, then add backoff or a circuit breaker and compare Candidate.',
    successMetric: 'Error rate < 1.0% and burn rate <= 1.0x at target load.',
  },
  {
    id: 'pb-cache-stampede',
    presetId: 'cache-aside',
    title: 'Cache saturation & cold miss cliff',
    domain: 'caching',
    severity: 'high',
    hypothesis:
      'A small hit-rate drop shifts disproportionate read traffic directly onto the primary store, causing non-linear p99 spikes.',
    mechanism:
      'Miss fraction flows to a lower-capacity database where utilization above 80% makes queueing delay climb hyperbolically.',
    experiment:
      'Inspect p99 latency and database utilisation before and after raising cache capacity or hit ratio.',
    successMetric: 'Database util <= 70% and p99 <= 250ms.',
  },
  {
    id: 'pb-breaker-trip',
    presetId: 'circuit-breaker',
    title: 'Fast-fail isolation with circuit breaker',
    domain: 'resilience',
    severity: 'high',
    hypothesis:
      'Opening a breaker sheds failing downstream calls quickly so caller thread pools stay available for healthy endpoints.',
    mechanism:
      'Fail-fast rejection avoids holding upstream slots during downstream stalls, breaking cascading queue buildup.',
    experiment:
      'Inject a slow fault on the downstream node and record whether upstream goodput remains stable.',
    successMetric: 'Bounded tail latency during active downstream fault.',
  },
  {
    id: 'pb-rate-limit',
    presetId: 'rate-limited-api',
    title: 'Admission control under spike load',
    domain: 'scaling',
    severity: 'high',
    hypothesis:
      'Shedding excess requests early at the edge protects core services from collapsing into timeout cascades.',
    mechanism:
      'Token-bucket admission caps queue entry so accepted requests complete inside their latency SLO.',
    experiment:
      'Switch traffic shape to spike, capture Baseline, then tune rate limiter burst/limit and diff p99.',
    successMetric: 'Goodput stays flat under spike without total outage.',
  },
  {
    id: 'pb-hot-shard',
    presetId: 'sharded-database',
    title: 'Hot-shard skew imbalance',
    domain: 'data',
    severity: 'high',
    hypothesis:
      'Even with ample cluster capacity, skewed key distribution overloads a single partition and drags down system p99.',
    mechanism:
      'Global averages mask per-shard saturation; tail latency tracks the hottest single shard queue.',
    experiment:
      'Increase key skew, compare hottest shard util against cluster average, and validate mitigation.',
    successMetric: 'All shards balanced under 80% utilisation.',
  },
  {
    id: 'pb-multi-region',
    presetId: 'multi-region',
    title: 'Regional failover blast radius',
    domain: 'scaling',
    severity: 'critical',
    hypothesis:
      'Losing one region immediately doubles pressure on the survivor; unprovisioned failover triggers a secondary outage.',
    mechanism:
      'Failover traffic stacks on existing local demand; static capacity without headroom saturates immediately.',
    experiment:
      'Crash one region node, capture Chaos Diff against steady-state Baseline, and check burn-rate exhaustion time.',
    successMetric: 'Surviving region sustains failover traffic with burn rate <= 6x.',
  },
];
