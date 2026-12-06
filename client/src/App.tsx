import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyAction,
  buildStoryOfDay,
  createVillage,
  deserialize,
  serialize,
  step,
  type Building,
  type EmoteKind,
  type PlayerAction,
  type PlayerActor,
  type VillageGlobalEventKind,
  type VillageState,
} from '@moonbase/shared';
import {
  getNightAmount,
  hitTestEntity,
  renderMoonbase,
  screenToWorld,
  type CameraState,
} from './render/moonbaseRenderer';
import { RoomClient, type RoomChatMessage, type VoicePeerDebug } from './net/roomClient';
import { VillagerPanel } from './components/VillagerPanel';
import { RelationshipWeb } from './components/RelationshipWeb';
import { RumorTracer } from './components/RumorTracer';
import { ModeModal } from './components/ModeModal';
import {
  playSoundEffect,
  unlockSoundEngine,
} from './audio/soundEngine';
import {
  DownloadIcon,
  LaughIcon,
  MicIcon,
  MicOffIcon,
  PointIcon,
  SaveIcon,
  SparkleIcon,
  SpeakerIcon,
  UploadIcon,
  UserIcon,
  WaveIcon,
} from './components/Icons';

const STORAGE_KEY = 'moonbase_craterlight_save_v2';

export function App() {
  const [mode, setMode] = useState<'offline' | 'online'>('offline');
  const [showModeModal, setShowModeModal] = useState(true);

  const stateRef = useRef<VillageState>(createVillage('SOL-2049'));
  const [, setTick] = useState(0); // forces lightweight React sync ~8fps for UI panels

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<CameraState>({ x: 1050, y: 1400, zoom: 0.72 });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    lastX: number;
    lastY: number;
  }>({ active: false, moved: false, lastX: 0, lastY: 0 });
  const keysRef = useRef<Set<string>>(new Set());

  const [hoveredActorId, setHoveredActorId] = useState<string | null>(null);
  const [hoveredBuildingId, setHoveredBuildingId] = useState<string | null>(null);
  const [selectedActorId, setSelectedActorId] = useState<string | null>('v_aria');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const [sideTab, setSideTab] = useState<'feed' | 'web' | 'rumors' | 'crew' | 'comms'>('feed');
  const [toast, setToast] = useState<string | null>(null);

  // Offline player avatar
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);

  // Online mode state
  const roomClientRef = useRef<RoomClient | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [roomLocked, setRoomLocked] = useState(false);
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatProximity, setChatProximity] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [pttMode, setPttMode] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoicePeerDebug[]>([]);
  const [blockedPeers, setBlockedPeers] = useState<Record<string, boolean>>({});
  const [peers, setPeers] = useState<Array<{ id: string; name: string; muted?: boolean }>>([]);
  const [awaySummary, setAwaySummary] = useState<string[] | null>(null);
  const [showStoryDay, setShowStoryDay] = useState(false);
  const [connectingOnline, setConnectingOnline] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  // Unlock WebAudio & preload faaa.mp3 on first user interaction
  useEffect(() => {
    const onFirstGesture = () => {
      void unlockSoundEngine();
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    return () => window.removeEventListener('pointerdown', onFirstGesture);
  }, []);

  // Load saved offline state if available on mount (still shows modal so user can pick Offline or Online)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        stateRef.current = deserialize(saved);
        setTick((t) => t + 1);
      }
    } catch {
      // ignore corrupt save
    }
  }, []);

  const dispatchAction = useCallback(
    (action: PlayerAction) => {
      void unlockSoundEngine();
      if (mode === 'online' && roomClientRef.current) {
        const sent = roomClientRef.current.sendAction(action);
        if (!sent) {
          if (action.type !== 'move_dir' && action.type !== 'stop') {
            showToast('Room connection interrupted — reconnecting...');
          }
          return;
        }
        if (action.type === 'set_speed') {
          stateRef.current.clock.speed = action.speed;
          setTick((t) => t + 1);
        }
      } else if (
        localPlayerId ||
        action.type === 'set_speed' ||
        action.type === 'trigger_event' ||
        action.type === 'join_player' ||
        action.type === 'leave_player'
      ) {
        const res = applyAction(stateRef.current, localPlayerId ?? 'system', action);
        if (!res.ok) {
          showToast(res.message);
        } else {
          if (res.soundEffect) {
            playSoundEffect(res.soundEffect);
          }
          if (
            action.type === 'set_speed' ||
            action.type === 'trigger_event' ||
            action.type === 'talk_villager' ||
            action.type === 'gift_villager' ||
            action.type === 'trade_villager' ||
            action.type === 'help_villager' ||
            action.type === 'insult_villager' ||
            action.type === 'apologize_villager' ||
            action.type === 'spread_rumor'
          ) {
            showToast(res.message);
          }
        }
        setTick((t) => t + 1);
      }
    },
    [mode, localPlayerId, showToast]
  );

  const toggleMic = useCallback(
    async (force?: boolean) => {
      if (!roomClientRef.current) return;
      const next = force !== undefined ? force : !micOn;
      const ok = await roomClientRef.current.setVoiceEnabled(
        next,
        peers.map((p) => p.id)
      );
      setMicOn(ok);
    },
    [micOn, peers]
  );

  // Keyboard WASD movement & Push-to-Talk [V] for local player
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      keysRef.current.add(k);
      if (
        k === 'v' &&
        !e.repeat &&
        pttMode &&
        mode === 'online' &&
        roomClientRef.current &&
        !micOn
      ) {
        void toggleMic(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === 'v' && pttMode && mode === 'online' && roomClientRef.current && micOn) {
        void toggleMic(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [mode, micOn, pttMode, toggleMic]);

  const loopRefs = useRef({
    mode,
    localPlayerId,
    hoveredBuildingId,
    selectedBuildingId,
    hoveredActorId,
    selectedActorId,
    dispatchAction,
  });
  loopRefs.current = {
    mode,
    localPlayerId,
    hoveredBuildingId,
    selectedBuildingId,
    hoveredActorId,
    selectedActorId,
    dispatchAction,
  };

  // Main 60fps simulation + Canvas 2D render loop (never torn down on hover/select)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;
    let moveSyncAccum = 0;
    let lastDir = { dx: 0, dy: 0 };

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const refs = loopRefs.current;

      // Keyboard WASD input
      if (refs.localPlayerId) {
        const keys = keysRef.current;
        const dx =
          (keys.has('d') || keys.has('arrowright') ? 1 : 0) -
          (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        const dy =
          (keys.has('s') || keys.has('arrowdown') ? 1 : 0) -
          (keys.has('w') || keys.has('arrowup') ? 1 : 0);

        moveSyncAccum += dt;
        if (
          dx !== lastDir.dx ||
          dy !== lastDir.dy ||
          ((dx !== 0 || dy !== 0) && moveSyncAccum > 0.18)
        ) {
          lastDir = { dx, dy };
          moveSyncAccum = 0;
          if (dx === 0 && dy === 0) {
            refs.dispatchAction({ type: 'stop' });
          } else {
            refs.dispatchAction({ type: 'move_dir', dx, dy });
          }
        }
      }

      if (refs.mode === 'offline') {
        step(stateRef.current, dt);
      } else {
        step(stateRef.current, 0);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderMoonbase(ctx, rect.width, rect.height, stateRef.current, cameraRef.current, {
            hoveredBuildingId: refs.hoveredBuildingId,
            selectedBuildingId: refs.selectedBuildingId,
            hoveredActorId: refs.hoveredActorId,
            selectedActorId: refs.selectedActorId,
            localPlayerId: refs.localPlayerId,
            animTime: now / 1000,
          });
          ctx.restore();
        }
      }

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.14) {
        uiSyncAccum = 0;
        setTick((t) => (t + 1) % 1000000);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const startOffline = (seed: string) => {
    roomClientRef.current?.disconnect();
    roomClientRef.current = null;
    stateRef.current = createVillage(seed);
    setMode('offline');
    setLocalPlayerId(null);
    setShowModeModal(false);
    setSelectedActorId('v_aria');
    setSelectedBuildingId(null);
    setAwaySummary(null);
    cameraRef.current = { x: 1050, y: 1400, zoom: 0.72 };
    showToast(`Offline Moonbase started (Seed: ${seed})`);
  };

  const connectOnline = (
    actionMode: 'create' | 'join',
    opts: {
      roomCode?: string;
      playerName: string;
      suitColor: string;
      role: PlayerActor['role'];
      seed?: string;
    }
  ) => {
    setConnectingOnline(true);
    const client = new RoomClient({
      onState: (serverState) => {
        stateRef.current = serverState;
        setTick((t) => t + 1);
      },
      onRoomJoined: (info) => {
        setConnectingOnline(false);
        setMode('online');
        setRoomCode(info.roomCode);
        setLocalPlayerId(info.playerId);
        setIsHost(info.isHost);
        setRoomLocked(info.locked);
        setShowModeModal(false);
        setSideTab('comms');
        if (info.awaySummary.length > 0) setAwaySummary(info.awaySummary);
        showToast(`Connected to room ${info.roomCode}`);
      },
      onChat: (msg) => {
        setChatMessages((prev) => [msg, ...prev].slice(0, 60));
      },
      onNotice: (text) => {
        setConnectingOnline(false);
        showToast(text);
      },
      onPeerList: (list) => setPeers(list),
      onVoiceStatus: (statusList) => setVoiceStatus(statusList),
      onSoundEffect: (kind) => playSoundEffect(kind),
      onDisconnect: (reason) => {
        setConnectingOnline(false);
        showToast(reason);
        setMicOn(false);
        setVoiceStatus([]);
      },
    });
    roomClientRef.current = client;
    client.connect({ mode: actionMode, ...opts });
  };

  // Mouse / Wheel Canvas Handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    void roomClientRef.current?.unlockAudio();
    if (e.button === 2 && localPlayerId) {
      const rect = e.currentTarget.getBoundingClientRect();
      const w = screenToWorld(
        e.clientX - rect.left,
        e.clientY - rect.top,
        rect.width,
        rect.height,
        cameraRef.current
      );
      dispatchAction({ type: 'move_to', x: w.x, y: w.y });
      return;
    }
    dragRef.current = {
      active: true,
      moved: false,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
      cameraRef.current.x -= dx / cameraRef.current.zoom;
      cameraRef.current.y -= dy / cameraRef.current.zoom;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      return;
    }

    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(sx, sy, rect.width, rect.height, cameraRef.current);
    const hit = hitTestEntity(w.x, w.y, stateRef.current);
    setHoveredActorId(hit.actorId);
    setHoveredBuildingId(hit.buildingId);
    setTooltipPos(hit.actorId || hit.buildingId ? { x: sx, y: sy } : null);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved || e.button !== 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const w = screenToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      cameraRef.current
    );
    const hit = hitTestEntity(w.x, w.y, stateRef.current);
    if (hit.actorId) {
      setSelectedActorId(hit.actorId);
      setSelectedBuildingId(null);
    } else if (hit.buildingId) {
      setSelectedBuildingId(hit.buildingId);
      setSelectedActorId(null);
    } else {
      setSelectedActorId(null);
      setSelectedBuildingId(null);
      if (e.shiftKey && localPlayerId) {
        dispatchAction({ type: 'move_to', x: w.x, y: w.y });
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = screenToWorld(sx, sy, rect.width, rect.height, cameraRef.current);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.32, Math.min(2.2, cameraRef.current.zoom * factor));
    cameraRef.current.zoom = nextZoom;
    const after = screenToWorld(sx, sy, rect.width, rect.height, cameraRef.current);
    cameraRef.current.x += before.x - after.x;
    cameraRef.current.y += before.y - after.y;
  };

  const toggleOfflineAvatar = () => {
    if (localPlayerId) {
      dispatchAction({ type: 'leave_player', playerId: localPlayerId });
      setLocalPlayerId(null);
      showToast('Offline explorer avatar removed');
    } else {
      const pid = 'player_local';
      dispatchAction({
        type: 'join_player',
        player: {
          id: pid,
          name: 'Aryan Joshi',
          suitColor: '#38bdf8',
          role: 'explorer',
        },
      });
      setLocalPlayerId(pid);
      showToast('Avatar spawned! Use WASD or Right-Click to walk.');
    }
  };

  const saveOffline = () => {
    localStorage.setItem(STORAGE_KEY, serialize(stateRef.current));
    showToast('Village saved to browser localStorage.');
  };

  const exportSaveJson = () => {
    const blob = new Blob([serialize(stateRef.current)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moonbase-${stateRef.current.seed}-sol${stateRef.current.clock.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importSaveJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((raw) => {
      try {
        stateRef.current = deserialize(raw);
        setMode('offline');
        setTick((t) => t + 1);
        showToast('Save imported successfully!');
      } catch {
        showToast('Invalid Moonbase JSON save file.');
      }
    });
  };

  const state = stateRef.current;
  const selectedVillager = state.villagers.find((v) => v.id === selectedActorId) ?? null;
  const selectedBuilding: Building | null =
    state.map.buildings.find((b) => b.id === selectedBuildingId) ?? null;
  const hoveredVillager = state.villagers.find((v) => v.id === hoveredActorId) ?? null;
  const hoveredBuilding =
    state.map.buildings.find((b) => b.id === hoveredBuildingId) ?? null;

  const nightAmt = getNightAmount(state.clock.hour, state.clock.minute);
  const phaseLabel =
    nightAmt > 0.5
      ? 'Lunar Night'
      : state.clock.hour >= 5 && state.clock.hour < 8
        ? 'Dawn'
        : state.clock.hour >= 17 && state.clock.hour < 20
          ? 'Dusk'
          : 'Solar Day';

  const storyToday = buildStoryOfDay(state, state.clock.day);

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="brand-group">
          <div className="brand-title">MOONBASE CRATERLIGHT</div>
          <span className={`badge ${mode === 'online' ? 'badge-blue' : 'badge-green'}`}>
            {mode === 'online' ? `Room ${roomCode}` : 'Offline Mode'}
          </span>
          <span className="badge badge-gray">Seed: {state.seed}</span>
        </div>

        <div className="clock-group">
          <div className="clock-readout">
            <strong>Sol {state.clock.day}</strong> ·{' '}
            {String(state.clock.hour).padStart(2, '0')}:
            {String(Math.floor(state.clock.minute)).padStart(2, '0')}{' '}
            <span className="muted-xs">({phaseLabel})</span>
          </div>
          <div className="speed-btns">
            {([0, 1, 4, 16] as const).map((sp) => (
              <button
                key={sp}
                className={`speed-btn ${state.clock.speed === sp ? 'active' : ''}`}
                onClick={() => dispatchAction({ type: 'set_speed', speed: sp })}
              >
                {sp === 0 ? 'Pause' : `${sp}x`}
              </button>
            ))}
          </div>
        </div>

        <div className="actions-group">
          <select
            className="mini-select"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              dispatchAction({
                type: 'trigger_event',
                kind: e.target.value as VillageGlobalEventKind,
              });
            }}
          >
            <option value="">Trigger Event...</option>
            <option value="solar_flare">Solar Flare</option>
            <option value="crystal_surge">Crystal Surge</option>
            <option value="supply_drop">Orbital Supply Drop</option>
            <option value="meteor_shower">Meteor Shower</option>
          </select>

          {mode === 'offline' && (
            <>
              <button className="btn-xs" onClick={toggleOfflineAvatar}>
                <UserIcon />
                {localPlayerId ? 'Hide Avatar' : 'Walk Avatar'}
              </button>
              <button className="btn-xs" onClick={saveOffline}>
                <SaveIcon />
                Save
              </button>
              <button className="btn-xs" onClick={exportSaveJson}>
                <DownloadIcon />
                Export
              </button>
              <label className="btn-xs file-label">
                <UploadIcon />
                Import
                <input type="file" accept=".json" hidden onChange={importSaveJson} />
              </label>
            </>
          )}

          <button className="btn-xs" onClick={() => setShowStoryDay(true)}>
            Daily Digest
          </button>
          <button className="btn-xs btn-gold" onClick={() => setShowModeModal(true)}>
            Modes / Rooms
          </button>
        </div>
      </header>

      {/* Main Viewport + Drawers */}
      <div className="main-area">
        {/* Left Chronicle Panel */}
        <aside className="side-panel left-panel">
          <div className="panel-tabs">
            <button
              className={sideTab === 'feed' ? 'active' : ''}
              onClick={() => setSideTab('feed')}
            >
              Story
            </button>
            <button
              className={sideTab === 'web' ? 'active' : ''}
              onClick={() => setSideTab('web')}
            >
              Web
            </button>
            <button
              className={sideTab === 'rumors' ? 'active' : ''}
              onClick={() => setSideTab('rumors')}
            >
              Rumors
            </button>
            <button
              className={sideTab === 'crew' ? 'active' : ''}
              onClick={() => setSideTab('crew')}
            >
              Crew
            </button>
            {mode === 'online' && (
              <button
                className={sideTab === 'comms' ? 'active' : ''}
                onClick={() => setSideTab('comms')}
              >
                Comms
              </button>
            )}
          </div>

          <div className="panel-body">
            {state.activeEvent.kind !== 'none' && (
              <div className="event-banner">
                <strong>{state.activeEvent.title}</strong> ({state.activeEvent.hoursRemaining}h)
                <div className="muted-xs">{state.activeEvent.description}</div>
              </div>
            )}

            {sideTab === 'feed' && (
              <div className="feed-list">
                {state.eventLog.slice(0, 45).map((ev) => (
                  <div
                    key={ev.id}
                    className={`feed-item ${ev.notable ? 'notable' : ''}`}
                  >
                    <div className="feed-meta">
                      <span className="badge badge-gray">{ev.category}</span>
                      <span>
                        Sol {ev.day} · {String(ev.hour).padStart(2, '0')}:
                        {String(ev.minute).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="feed-text">{ev.text}</div>
                  </div>
                ))}
              </div>
            )}

            {sideTab === 'web' && (
              <RelationshipWeb
                state={state}
                selectedId={selectedActorId}
                onSelectVillager={(id) => {
                  setSelectedActorId(id);
                  setSelectedBuildingId(null);
                }}
              />
            )}

            {sideTab === 'rumors' && <RumorTracer state={state} />}

            {sideTab === 'crew' && (
              <div className="crew-list">
                {state.villagers.map((v) => (
                  <button
                    key={v.id}
                    className={`crew-row ${selectedActorId === v.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedActorId(v.id);
                      setSelectedBuildingId(null);
                      cameraRef.current.x = v.x;
                      cameraRef.current.y = v.y;
                    }}
                  >
                    <span className="dot-inline" style={{ background: v.suitColor }} />
                    <div className="crew-info">
                      <strong>{v.name}</strong>
                      <span className="muted-xs">
                        {v.job} · {v.activityLabel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {sideTab === 'comms' && mode === 'online' && (
              <div className="comms-box">
                <div className="section-title">Proximity Voice & Chat</div>
                <div className="voice-controls">
                  <div className="btn-wrap">
                    <button
                      className={`btn-xs ${micOn ? 'btn-green' : ''}`}
                      onClick={() => void toggleMic()}
                    >
                      {micOn ? <MicIcon /> : <MicOffIcon />}
                      {micOn
                        ? pttMode
                          ? 'Mic Live (Hold V)'
                          : 'Disable Mic'
                        : pttMode
                          ? 'Push-to-Talk (Hold V)'
                          : 'Enable Mic'}
                    </button>
                    <button
                      className="btn-xs"
                      onClick={() => {
                        setPttMode((v) => !v);
                        if (micOn) void toggleMic(false);
                      }}
                    >
                      {pttMode ? 'Switch to Open Mic' : 'Switch to PTT (V)'}
                    </button>
                    <button
                      className="btn-xs"
                      onClick={() => void roomClientRef.current?.unlockAudio()}
                    >
                      <SpeakerIcon />
                      Enable Speakers
                    </button>
                  </div>
                  <div className="emote-bar">
                    {(
                      [
                        ['wave', WaveIcon],
                        ['laugh', LaughIcon],
                        ['point', PointIcon],
                        ['sparkle', SparkleIcon],
                      ] as Array<[EmoteKind, typeof WaveIcon]>
                    ).map(([em, IconComp]) => (
                      <button
                        key={em}
                        className="btn-xs"
                        onClick={() => dispatchAction({ type: 'emote', emote: em })}
                      >
                        <IconComp />
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {peers.length > 0 && (
                  <div className="peers-box">
                    <div className="section-mini">Players in Room ({peers.length})</div>
                    {peers.map((p) => {
                      const vs = voiceStatus.find((x) => x.peerId === p.id);
                      const isBlocked = Boolean(blockedPeers[p.id]);
                      return (
                        <div key={p.id} className="peer-card">
                          <div className="peer-row">
                            <span>
                              {p.name}
                              {p.muted && <span className="muted-xs"> (muted)</span>}
                            </span>
                            <div className="peer-btns">
                              {p.id !== localPlayerId && (
                                <button
                                  className="btn-xs"
                                  onClick={() => {
                                    const nextBlocked = !isBlocked;
                                    setBlockedPeers((prev) => ({
                                      ...prev,
                                      [p.id]: nextBlocked,
                                    }));
                                    roomClientRef.current?.setPeerBlocked(p.id, nextBlocked);
                                  }}
                                >
                                  {isBlocked ? 'Unblock' : 'Block'}
                                </button>
                              )}
                              {isHost && p.id !== localPlayerId && (
                                <>
                                  <button
                                    className="btn-xs"
                                    onClick={() =>
                                      roomClientRef.current?.sendHostCommand('mute', p.id)
                                    }
                                  >
                                    Host Mute
                                  </button>
                                  <button
                                    className="btn-xs btn-danger"
                                    onClick={() =>
                                      roomClientRef.current?.sendHostCommand('kick', p.id)
                                    }
                                  >
                                    Kick
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          {p.id !== localPlayerId && (
                            <div className="peer-audio-meta">
                              <span className="muted-xs">
                                {vs
                                  ? `Voice: ${vs.connectionState}${vs.distance !== null ? ` · ${vs.distance}px · ${vs.gain}%` : ''}`
                                  : 'Voice: idle (enable mic to link)'}
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                defaultValue={100}
                                className="vol-slider"
                                title="Player volume"
                                onChange={(e) =>
                                  roomClientRef.current?.setPeerVolume(
                                    p.id,
                                    Number(e.target.value) / 100
                                  )
                                }
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {isHost && (
                      <button
                        className="btn-xs"
                        style={{ marginTop: 6 }}
                        onClick={() =>
                          roomClientRef.current?.sendHostCommand('lock', undefined, !roomLocked)
                        }
                      >
                        {roomLocked ? 'Unlock Room' : 'Lock Room'}
                      </button>
                    )}
                  </div>
                )}

                <form
                  className="chat-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    roomClientRef.current?.sendChat(chatInput.trim(), chatProximity);
                    setChatInput('');
                  }}
                >
                  <label className="muted-xs" style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={chatProximity}
                      onChange={(e) => setChatProximity(e.target.checked)}
                    />
                    Proximity only
                  </label>
                  <div className="join-row">
                    <input
                      className="text-input"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Say something..."
                    />
                    <button className="btn-xs btn-gold" type="submit">
                      Send
                    </button>
                  </div>
                </form>

                <div className="chat-log">
                  {chatMessages.map((m) => (
                    <div key={m.id} className="chat-line">
                      <strong>{m.senderName}</strong>{' '}
                      {m.proximity && <span className="muted-xs">(near)</span>}: {m.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Center Canvas */}
        <main className="canvas-wrap">
          <canvas
            ref={canvasRef}
            className="moonbase-canvas"
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              dragRef.current.active = false;
              setTooltipPos(null);
            }}
            onWheel={handleWheel}
          />

          {/* Hover Tooltip */}
          {tooltipPos && (hoveredVillager || hoveredBuilding) && (
            <div
              className="canvas-tooltip"
              style={{ left: tooltipPos.x + 14, top: tooltipPos.y + 14 }}
            >
              {hoveredVillager ? (
                <>
                  <strong>{hoveredVillager.name}</strong> — {hoveredVillager.job}
                  <div className="muted-xs">{hoveredVillager.activityLabel}</div>
                </>
              ) : hoveredBuilding ? (
                <>
                  <strong>{hoveredBuilding.name}</strong>
                  <div className="muted-xs">{hoveredBuilding.tags.join(' · ')}</div>
                </>
              ) : null}
            </div>
          )}

          {/* Floating Avatar Emote & Mic Quick Bar */}
          {localPlayerId && (
            <div className="floating-emote-bar">
              {mode === 'online' && (
                <button
                  className={`btn-xs ${micOn ? 'btn-green' : ''}`}
                  onClick={() => void toggleMic()}
                  title={micOn ? 'Disable Mic' : 'Enable Mic'}
                >
                  {micOn ? <MicIcon /> : <MicOffIcon />}
                  {micOn ? 'Mic On' : 'Mic Off'}
                </button>
              )}
              {(
                [
                  ['wave', WaveIcon],
                  ['laugh', LaughIcon],
                  ['point', PointIcon],
                  ['sparkle', SparkleIcon],
                ] as Array<[EmoteKind, typeof WaveIcon]>
              ).map(([em, IconComp]) => (
                <button
                  key={em}
                  className="btn-xs"
                  onClick={() => dispatchAction({ type: 'emote', emote: em })}
                >
                  <IconComp />
                  {em}
                </button>
              ))}
            </div>
          )}

          {/* Controls hint */}
          <div className="controls-hint">
            Drag to pan · Scroll to zoom · Click villager/building to inspect
            {localPlayerId ? ' · WASD or Right-Click to walk' : ''}
          </div>

          {toast && <div className="toast-pill">{toast}</div>}
        </main>

        {/* Right Inspector Panel */}
        {(selectedVillager || selectedBuilding) && (
          <aside className="side-panel right-panel">
            {selectedVillager ? (
              <VillagerPanel
                state={state}
                villager={selectedVillager}
                hasLocalPlayer={Boolean(localPlayerId)}
                onPlayerAction={dispatchAction}
                onSelectVillager={(id) => setSelectedActorId(id)}
                onClose={() => setSelectedActorId(null)}
              />
            ) : selectedBuilding ? (
              <div className="inspector-card">
                <div className="inspector-header">
                  <div className="inspector-title">
                    <h3>{selectedBuilding.name}</h3>
                    <div className="muted-sm">
                      Tags: {selectedBuilding.tags.join(', ')}
                    </div>
                  </div>
                  <button
                    className="icon-btn"
                    onClick={() => setSelectedBuildingId(null)}
                  >
                    ×
                  </button>
                </div>
                <p className="diary-text">{selectedBuilding.description}</p>
                {selectedBuilding.occupantIds.length > 0 && (
                  <div className="panel-section">
                    <div className="section-mini">Residents</div>
                    {selectedBuilding.occupantIds.map((vid) => {
                      const rv = state.villagers.find((x) => x.id === vid);
                      if (!rv) return null;
                      return (
                        <button
                          key={vid}
                          className="crew-row"
                          onClick={() => {
                            setSelectedActorId(rv.id);
                            setSelectedBuildingId(null);
                          }}
                        >
                          <span
                            className="dot-inline"
                            style={{ background: rv.suitColor }}
                          />
                          <span>
                            {rv.name} ({rv.job})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
          </aside>
        )}
      </div>

      {/* Mode Selection Modal */}
      {showModeModal && (
        <ModeModal
          initialSeed={state.seed}
          connecting={connectingOnline}
          onStartOffline={startOffline}
          onCreateOnline={(opts) => connectOnline('create', opts)}
          onJoinOnline={(opts) => connectOnline('join', opts)}
          onClose={() => setShowModeModal(false)}
        />
      )}

      {/* Away Summary / Story of the Day Modal */}
      {(awaySummary || showStoryDay) && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <h3>
                {awaySummary ? 'While You Were Away' : `Sol ${storyToday.day} — Story of the Day`}
              </h3>
              <button
                className="icon-btn"
                onClick={() => {
                  setAwaySummary(null);
                  setShowStoryDay(false);
                }}
              >
                ×
              </button>
            </div>
            <div className="diary-list">
              {(awaySummary ?? storyToday.headlines).map((line, i) => (
                <div key={i} className="diary-entry">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
