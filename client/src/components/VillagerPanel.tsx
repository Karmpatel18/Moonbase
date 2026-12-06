import { useState } from 'react';
import { ITEM_LABELS, type PlayerAction, type VillageState, type Villager } from '@moonbase/shared';

interface Props {
  state: VillageState;
  villager: Villager;
  hasLocalPlayer: boolean;
  onPlayerAction: (action: PlayerAction) => void;
  onSelectVillager: (id: string) => void;
  onClose: () => void;
}

export function VillagerPanel({
  state,
  villager,
  hasLocalPlayer,
  onPlayerAction,
  onSelectVillager,
  onClose,
}: Props) {
  const [tab, setTab] = useState<'opinions' | 'diary' | 'memories' | 'gear'>('opinions');
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);

  const actorName = (id: string) =>
    state.villagers.find((v) => v.id === id)?.name ??
    state.players[id]?.name ??
    id;

  const opinionRows = [
    ...state.villagers
      .filter((v) => v.id !== villager.id)
      .map((other) => ({
        id: other.id,
        name: other.name,
        job: other.job,
        suitColor: other.suitColor,
        isVillager: true,
        opinion: villager.opinions[other.id],
      })),
    ...Object.values(state.players).map((p) => ({
      id: p.id,
      name: `${p.name} (Visitor)`,
      job: p.role,
      suitColor: p.suitColor,
      isVillager: false,
      opinion: villager.opinions[p.id],
    })),
  ].sort((a, b) => (b.opinion?.sentiment ?? 0) - (a.opinion?.sentiment ?? 0));

  const verifiedEvent = highlightedEventId
    ? state.eventLog.find((e) => e.id === highlightedEventId)
    : null;

  const needItems: Array<[string, number, string]> = [
    ['Hunger', villager.needs.hunger, '#4ade80'],
    ['Energy', villager.needs.energy, '#38bdf8'],
    ['Social', villager.needs.social, '#f472b6'],
    ['Comfort', villager.needs.comfort, '#fbbf24'],
    ['Purpose', villager.needs.purpose, '#a78bfa'],
  ];

  return (
    <div className="inspector-card">
      <div className="inspector-header">
        <div className="inspector-avatar" style={{ background: villager.suitColor }} />
        <div className="inspector-title">
          <h3>{villager.name}</h3>
          <div className="muted-sm">
            {villager.job} · Age {villager.age} · {villager.traits.join(', ')}
          </div>
          <div className="activity-pill">{villager.activityLabel}</div>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      {/* Needs */}
      <div className="needs-grid">
        {needItems.map(([label, val, color]) => (
          <div key={label} className="need-row">
            <span className="need-label">{label}</span>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{ width: `${Math.round(val)}%`, background: color }}
              />
            </div>
            <span className="need-val">{Math.round(val)}</span>
          </div>
        ))}
      </div>

      {/* Player interaction bar */}
      {hasLocalPlayer && (
        <div className="player-interact-bar">
          <div className="muted-xs" style={{ marginBottom: 4 }}>
            Avatar Interactions (walk close first):
          </div>
          <div className="btn-wrap">
            <button
              className="btn-xs"
              onClick={() =>
                onPlayerAction({ type: 'talk_villager', villagerId: villager.id })
              }
            >
              Gupshup (Talk)
            </button>
            <button
              className="btn-xs"
              onClick={() =>
                onPlayerAction({
                  type: 'gift_villager',
                  villagerId: villager.id,
                  credits: 8,
                })
              }
            >
              Baksheesh 8 Cr
            </button>
            <button
              className="btn-xs"
              onClick={() =>
                onPlayerAction({ type: 'trade_villager', villagerId: villager.id })
              }
            >
              Dhanda: Buy {ITEM_LABELS[villager.produces] ?? villager.produces}
            </button>
            <button
              className="btn-xs"
              onClick={() =>
                onPlayerAction({ type: 'help_villager', villagerId: villager.id })
              }
            >
              Jugaad Help
            </button>
            <button
              className="btn-xs"
              onClick={() =>
                onPlayerAction({ type: 'apologize_villager', villagerId: villager.id })
              }
            >
              Maafi Maango
            </button>
            <button
              className="btn-xs btn-danger"
              onClick={() =>
                onPlayerAction({ type: 'insult_villager', villagerId: villager.id })
              }
            >
              Bezzati (Insult)
            </button>
            <button
              className="btn-xs"
              onClick={() =>
                onPlayerAction({ type: 'spread_rumor', villagerId: villager.id })
              }
            >
              Masala Chugli
            </button>
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="subtabs">
        {(['opinions', 'diary', 'memories', 'gear'] as const).map((t) => (
          <button
            key={t}
            className={`subtab ${tab === t ? 'active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'opinions'
              ? 'Opinions'
              : t === 'diary'
                ? `Diary (${villager.diary.length})`
                : t === 'memories'
                  ? `Memories (${villager.memories.length})`
                  : 'Gear'}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="inspector-scroll">
        {tab === 'opinions' && (
          <div className="opinion-list">
            {opinionRows.map((row) => {
              const sent = row.opinion?.sentiment ?? 0;
              const label = row.opinion?.state ?? 'neutral';
              const pct = Math.round((sent + 100) / 2);
              const color =
                sent >= 28
                  ? '#4ade80'
                  : sent >= 10
                    ? '#38bdf8'
                    : sent <= -25
                      ? '#ef4444'
                      : sent <= -10
                        ? '#f59e0b'
                        : '#94a3b8';

              return (
                <div
                  key={row.id}
                  className="opinion-row"
                  onClick={() => row.isVillager && onSelectVillager(row.id)}
                  style={{ cursor: row.isVillager ? 'pointer' : 'default' }}
                >
                  <div className="opinion-top">
                    <span>
                      <span
                        className="dot-inline"
                        style={{ background: row.suitColor }}
                      />
                      <strong>{row.name}</strong>
                    </span>
                    <span className="rel-tag" style={{ color }}>
                      {label} ({sent >= 0 ? `+${sent}` : sent})
                    </span>
                  </div>
                  <div className="bar-track thin">
                    <div
                      className="bar-fill"
                      style={{ width: `${pct}%`, background: color }}
                    />
                  </div>
                  {row.opinion && (
                    <div className="muted-xs">
                      Trust {row.opinion.trust} · Affection {row.opinion.affection} ·
                      Respect {row.opinion.respect}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'diary' && (
          <div className="diary-list">
            {villager.diary.length === 0 ? (
              <p className="muted-sm">
                Diary is written at the end of each lunar day (00:00). Fast-forward to
                4x or 16x to read Sol 1’s entry!
              </p>
            ) : (
              villager.diary.map((entry) => (
                <div key={entry.id} className="diary-entry">
                  <div className="diary-head">
                    <strong>Sol {entry.day}</strong>
                    <span className="badge badge-blue">{entry.moodLabel}</span>
                  </div>
                  <p className="diary-text">{entry.text}</p>
                  {entry.linkedEventIds.length > 0 && (
                    <div className="diary-links">
                      <span className="muted-xs">Verified events: </span>
                      {entry.linkedEventIds.map((evId) => (
                        <button
                          key={evId}
                          className="link-chip"
                          onClick={() =>
                            setHighlightedEventId(
                              highlightedEventId === evId ? null : evId
                            )
                          }
                        >
                          {evId}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {verifiedEvent && (
              <div className="verified-event-box">
                <strong>Authoritative Event ({verifiedEvent.id}):</strong>{' '}
                {verifiedEvent.text}
                <div className="muted-xs">
                  Sol {verifiedEvent.day} ·{' '}
                  {String(verifiedEvent.hour).padStart(2, '0')}:
                  {String(verifiedEvent.minute).padStart(2, '0')} @{' '}
                  {verifiedEvent.locationName}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'memories' && (
          <div className="memory-list">
            <div className="section-mini">Believed Rumors</div>
            {villager.believedRumorIds.length === 0 ? (
              <p className="muted-xs">None currently believed.</p>
            ) : (
              villager.believedRumorIds.map((rid) => {
                const r = state.rumors.find((x) => x.id === rid);
                if (!r) return null;
                return (
                  <div key={rid} className="rumor-chip-card">
                    “{r.text}” <span className="muted-xs">(Sev {r.severity})</span>
                  </div>
                );
              })
            )}

            <div className="section-mini" style={{ marginTop: 10 }}>
              Recent Memories
            </div>
            {villager.memories.length === 0 ? (
              <p className="muted-xs">No recorded memories yet.</p>
            ) : (
              villager.memories.slice(0, 14).map((m) => (
                <div key={m.id} className="memory-item">
                  <div className="memory-head">
                    <span
                      className={`badge ${
                        m.sourceType === 'firsthand' ? 'badge-green' : 'badge-amber'
                      }`}
                    >
                      {m.sourceType === 'firsthand'
                        ? 'Firsthand'
                        : `Heard from ${m.sourceId ? actorName(m.sourceId) : 'someone'}`}
                    </span>
                    <span className="muted-xs">
                      Sol {m.day} · {Math.round(m.certainty * 100)}% sure
                    </span>
                  </div>
                  <div className="memory-body">{m.summary}</div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'gear' && (
          <div className="gear-box">
            <div className="stat-row">
              <span>Lunar Credits</span>
              <strong>{villager.credits} Cr</strong>
            </div>
            <div className="stat-row">
              <span>Mood Score</span>
              <strong>{villager.mood}</strong>
            </div>
            <div className="stat-row">
              <span>Produces</span>
              <strong>{ITEM_LABELS[villager.produces] ?? villager.produces}</strong>
            </div>
            <div className="section-mini" style={{ marginTop: 10 }}>
              Inventory
            </div>
            <div className="inv-grid">
              {Object.entries(villager.inventory)
                .filter(([, q]) => q > 0)
                .map(([k, q]) => (
                  <div key={k} className="inv-item">
                    <span>{ITEM_LABELS[k] ?? k}</span>
                    <strong>×{q}</strong>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
