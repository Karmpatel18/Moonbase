import { useState } from 'react';
import type { VillageState } from '@moonbase/shared';

interface Props {
  state: VillageState;
}

export function RumorTracer({ state }: Props) {
  const [selectedRumorId, setSelectedRumorId] = useState<string | null>(
    state.rumors[0]?.id ?? null
  );

  const actorName = (id: string) =>
    state.villagers.find((v) => v.id === id)?.name ??
    state.players[id]?.name ??
    id;

  const active =
    state.rumors.find((r) => r.id === selectedRumorId) ?? state.rumors[0] ?? null;

  return (
    <div className="panel-section">
      <div className="section-title">Rumor Tracer & Mutation Lineage</div>
      {state.rumors.length === 0 ? (
        <p className="muted-sm">No rumors circulating yet. Wait for crew interactions.</p>
      ) : (
        <>
          <div className="rumor-list">
            {state.rumors.slice(0, 10).map((r) => (
              <button
                key={r.id}
                className={`rumor-pill ${active?.id === r.id ? 'active' : ''}`}
                onClick={() => setSelectedRumorId(r.id)}
              >
                <div className="rumor-pill-head">
                  <span className="badge badge-amber">
                    Sev {r.severity} | {r.lineage.length} hops
                  </span>
                  <span className="muted-xs">Sol {r.createdDay}</span>
                </div>
                <div className="rumor-pill-text">{r.text}</div>
              </button>
            ))}
          </div>

          {active && (
            <div className="rumor-trace-box">
              <div className="trace-meta">
                <strong>Subject:</strong> {actorName(active.subjectId)} &nbsp;|&nbsp;{' '}
                <strong>Origin:</strong> {actorName(active.originatorId)} (Sol{' '}
                {active.createdDay}, {String(active.createdHour).padStart(2, '0')}:00)
              </div>
              <div className="lineage-list">
                {active.lineage.map((hop, idx) => (
                  <div key={idx} className="lineage-hop">
                    <div className="hop-header">
                      <span>
                        #{idx + 1}{' '}
                        {idx === 0
                          ? `${actorName(hop.fromId)} started`
                          : `${actorName(hop.fromId)} → ${actorName(hop.toId)}`}
                      </span>
                      <span
                        className={`badge ${
                          hop.mutated
                            ? 'badge-red'
                            : hop.believed
                              ? 'badge-green'
                              : 'badge-gray'
                        }`}
                      >
                        {hop.mutated
                          ? 'Mutated'
                          : hop.believed
                            ? 'Believed'
                            : 'Doubted'}
                      </span>
                    </div>
                    <div className="hop-note">{hop.mutationNote}</div>
                    <div className="hop-claim">"{hop.claimSnapshot}"</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
