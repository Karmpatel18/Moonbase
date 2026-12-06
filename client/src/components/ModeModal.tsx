import { useState } from 'react';
import type { PlayerActor } from '@moonbase/shared';

interface Props {
  initialSeed: string;
  connecting?: boolean;
  onStartOffline: (seed: string) => void;
  onCreateOnline: (opts: {
    playerName: string;
    suitColor: string;
    role: PlayerActor['role'];
    seed: string;
  }) => void;
  onJoinOnline: (opts: {
    roomCode: string;
    playerName: string;
    suitColor: string;
    role: PlayerActor['role'];
  }) => void;
  onClose?: () => void;
}

const SUIT_COLORS = ['#38bdf8', '#f59e0b', '#ec4899', '#34d399', '#a78bfa', '#f87171'];
const ROLES: Array<{ id: PlayerActor['role']; label: string }> = [
  { id: 'explorer', label: 'Explorer' },
  { id: 'trader', label: 'Trader (Price Perk)' },
  { id: 'gossip', label: 'Gossip (Rumor Perk)' },
  { id: 'mediator', label: 'Mediator (Repair Perk)' },
  { id: 'troublemaker', label: 'Troublemaker' },
];

export function ModeModal({
  initialSeed,
  connecting = false,
  onStartOffline,
  onCreateOnline,
  onJoinOnline,
  onClose,
}: Props) {
  const [seed, setSeed] = useState(initialSeed);
  const [playerName, setPlayerName] = useState('Aryan Joshi');
  const [suitColor, setSuitColor] = useState(SUIT_COLORS[0]);
  const [role, setRole] = useState<PlayerActor['role']>('explorer');
  const [roomCode, setRoomCode] = useState('');

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2>Moonbase Craterlight</h2>
            <p className="muted-sm">
              A tiny living lunar settlement — 12 villagers with memories, rumors,
              opinions & diaries.
            </p>
          </div>
          {onClose && (
            <button className="icon-btn" onClick={onClose}>
              ×
            </button>
          )}
        </div>

        <div className="modal-columns">
          <div className="mode-box">
            <div className="badge badge-green">Phase 1 · Offline Mode</div>
            <h3>Play Offline (Local)</h3>
            <p className="muted-sm">
              Runs 100% in your browser with no network needed. Save to localStorage or
              export JSON.
            </p>
            <label className="field-label">
              Village Seed
              <input
                className="text-input"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="SOL-2049"
              />
            </label>
            <button
              className="btn-primary"
              onClick={() => onStartOffline(seed.trim() || 'SOL-2049')}
            >
              Launch Offline Moonbase
            </button>
          </div>

          <div className="mode-box">
            <div className="badge badge-blue">Phase 2 · Online Rooms</div>
            <h3>Shared Village & Proximity Voice</h3>
            <label className="field-label">
              Your Callsign
              <input
                className="text-input"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                maxLength={20}
              />
            </label>
            <div className="field-row">
              <label className="field-label" style={{ flex: 1 }}>
                Role
                <select
                  className="text-input"
                  value={role}
                  onChange={(e) => setRole(e.target.value as PlayerActor['role'])}
                >
                  {ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <div className="field-label">Suit</div>
                <div className="color-dots">
                  {SUIT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-dot ${suitColor === c ? 'active' : ''}`}
                      style={{ background: c }}
                      onClick={() => setSuitColor(c)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="online-actions">
              <button
                className="btn-primary"
                disabled={connecting}
                onClick={() =>
                  onCreateOnline({
                    playerName: playerName.trim() || 'Visitor',
                    suitColor,
                    role,
                    seed: seed.trim() || 'SOL-2049',
                  })
                }
              >
                {connecting ? 'Connecting to server...' : 'Create New Room'}
              </button>

              <div className="join-row">
                <input
                  className="text-input"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="Room Code (e.g. LUNA-742)"
                />
                <button
                  className="btn-secondary"
                  disabled={connecting}
                  onClick={() =>
                    roomCode.trim() &&
                    onJoinOnline({
                      roomCode: roomCode.trim(),
                      playerName: playerName.trim() || 'Visitor',
                      suitColor,
                      role,
                    })
                  }
                >
                  {connecting ? '...' : 'Join'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
