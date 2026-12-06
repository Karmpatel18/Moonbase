import type { PlayerAction, PlayerActor, VillageState, WorldMap } from '@moonbase/shared';
import type { SoundEffectKind } from '../audio/soundEngine';

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  proximity: boolean;
  timestamp: number;
}

export interface VoicePeerDebug {
  peerId: string;
  connectionState: RTCPeerConnectionState;
  hasRemoteAudio: boolean;
  distance: number | null;
  gain: number;
}

export interface RoomCallbacks {
  onState: (state: VillageState) => void;
  onRoomJoined: (info: {
    roomCode: string;
    playerId: string;
    isHost: boolean;
    locked: boolean;
    awaySummary: string[];
  }) => void;
  onChat: (msg: RoomChatMessage) => void;
  onNotice: (text: string) => void;
  onPeerList: (peers: Array<{ id: string; name: string; muted?: boolean }>) => void;
  onVoiceStatus?: (peers: VoicePeerDebug[]) => void;
  onSoundEffect?: (kind: SoundEffectKind) => void;
  onDisconnect: (reason: string) => void;
}

interface VoicePeer {
  peerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  remoteStream: MediaStream | null;
  gainNode?: GainNode;
  volume: number;
  blocked: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  hasRemoteAudio: boolean;
  pendingIce: RTCIceCandidateInit[];
  lastDistance: number | null;
  lastGain: number;
}

export class RoomClient {
  private ws: WebSocket | null = null;
  private callbacks: RoomCallbacks;
  public roomCode = '';
  public playerId = '';
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private voicePeers = new Map<string, VoicePeer>();
  private knownPeers: Array<{ id: string; name: string; muted?: boolean }> = [];
  private micActive = false;
  private cachedMap: WorldMap | null = null;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private intentionalDisconnect = false;
  private lastParams: {
    mode: 'create' | 'join';
    roomCode?: string;
    playerName: string;
    suitColor: string;
    role: PlayerActor['role'];
    seed?: string;
  } | null = null;

  constructor(callbacks: RoomCallbacks) {
    this.callbacks = callbacks;
  }

  connect(params: {
    mode: 'create' | 'join';
    roomCode?: string;
    playerName: string;
    suitColor: string;
    role: PlayerActor['role'];
    seed?: string;
  }): void {
    this.disconnect();
    this.intentionalDisconnect = false;
    this.lastParams = params;
    this.openSocket(params);
  }

  private openSocket(params: {
    mode: 'create' | 'join';
    roomCode?: string;
    playerName: string;
    suitColor: string;
    role: PlayerActor['role'];
    seed?: string;
  }): void {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: params.mode === 'create' ? 'create_room' : 'join_room',
          roomCode: params.roomCode?.trim().toUpperCase(),
          playerName: params.playerName,
          suitColor: params.suitColor,
          role: params.role,
          seed: params.seed,
        })
      );
      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'room_joined') {
          this.roomCode = msg.roomCode;
          this.playerId = msg.playerId;
          // Future reconnects rejoin the assigned roomCode
          if (this.lastParams) {
            this.lastParams = { ...this.lastParams, mode: 'join', roomCode: msg.roomCode };
          }
          if (msg.state?.map) {
            this.cachedMap = msg.state.map;
          }
          this.callbacks.onRoomJoined({
            roomCode: msg.roomCode,
            playerId: msg.playerId,
            isHost: Boolean(msg.isHost),
            locked: Boolean(msg.locked),
            awaySummary: msg.awaySummary ?? [],
          });
          if (msg.state) this.callbacks.onState(msg.state);
        } else if (msg.type === 'state') {
          if (msg.state?.map) this.cachedMap = msg.state.map;
          this.callbacks.onState(msg.state);
          this.updateProximityAudio(msg.state);
        } else if (msg.type === 'tick' && msg.patch && this.cachedMap) {
          const mergedState: VillageState = {
            ...msg.patch,
            map: this.cachedMap,
          };
          this.callbacks.onState(mergedState);
          this.updateProximityAudio(mergedState);
        } else if (msg.type === 'chat') {
          this.callbacks.onChat(msg.message);
        } else if (msg.type === 'notice') {
          this.callbacks.onNotice(msg.text);
        } else if (msg.type === 'peers') {
          const list = (msg.peers ?? []) as Array<{
            id: string;
            name: string;
            muted?: boolean;
          }>;
          this.knownPeers = list;
          this.syncPeersWithRoom(list);
          this.callbacks.onPeerList(list);
        } else if (msg.type === 'rtc_signal') {
          await this.handleRtcSignal(msg);
        } else if (msg.type === 'sfx' && typeof msg.kind === 'string') {
          this.callbacks.onSoundEffect?.(msg.kind as SoundEffectKind);
        } else if (msg.type === 'error') {
          this.callbacks.onNotice(msg.message ?? 'Room error');
        } else if (msg.type === 'kicked') {
          this.intentionalDisconnect = true;
          this.callbacks.onDisconnect(msg.reason ?? 'Removed by host');
          this.disconnect();
        }
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => {
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (!this.intentionalDisconnect && this.lastParams?.roomCode) {
        this.callbacks.onNotice('Connection interrupted — reconnecting...');
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        const retryParams = this.lastParams;
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.intentionalDisconnect) this.openSocket(retryParams);
        }, 2000);
      } else {
        this.callbacks.onDisconnect('Disconnected from server');
      }
    };
  }

  sendAction(action: PlayerAction): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'action', action }));
      return true;
    }
    return false;
  }

  sendChat(text: string, proximity: boolean): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text, proximity }));
    }
  }

  sendHostCommand(
    command: 'kick' | 'mute' | 'lock',
    targetId?: string,
    locked?: boolean
  ): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'host_cmd', command, targetId, locked }));
    }
  }

  /**
   * Ensures WebAudio context is unlocked inside a user gesture so incoming voice plays cleanly.
   */
  async unlockAudio(): Promise<void> {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioContext();
      }
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      for (const vp of this.voicePeers.values()) {
        this.attachOrUpdateAudioRouting(vp);
        vp.audioEl.play().catch(() => {});
      }
    } catch {
      // AudioContext unavailable
    }
  }

  async setVoiceEnabled(enabled: boolean, peerIds?: string[]): Promise<boolean> {
    await this.unlockAudio();

    if (!enabled) {
      this.micActive = false;
      if (this.localStream) {
        this.localStream.getTracks().forEach((t) => (t.enabled = false));
      }
      this.sendAction({ type: 'set_speaking', speaking: false });
      return false;
    }

    try {
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      }
      this.localStream.getTracks().forEach((t) => (t.enabled = true));
      this.micActive = true;
      this.sendAction({ type: 'set_speaking', speaking: true });

      const targets = peerIds ?? this.knownPeers.map((p) => p.id);
      for (const pid of targets) {
        if (pid === this.playerId) continue;
        const vp = this.getOrCreatePeer(pid);
        await this.ensureLocalTracksOnPeer(vp);
      }
      this.emitVoiceStatus();
      return true;
    } catch {
      this.callbacks.onNotice('Microphone access unavailable or blocked by browser.');
      return false;
    }
  }

  setPeerBlocked(peerId: string, blocked: boolean): void {
    const vp = this.voicePeers.get(peerId);
    if (vp) {
      vp.blocked = blocked;
      this.applyPeerGain(vp, vp.lastGain);
    }
  }

  setPeerVolume(peerId: string, vol: number): void {
    const vp = this.voicePeers.get(peerId);
    if (vp) {
      vp.volume = Math.max(0, Math.min(1, vol));
      this.applyPeerGain(vp, vp.lastGain);
    }
  }

  private syncPeersWithRoom(list: Array<{ id: string; name: string; muted?: boolean }>): void {
    const activeSet = new Set(list.map((p) => p.id));

    for (const [pid, vp] of this.voicePeers.entries()) {
      if (!activeSet.has(pid)) {
        vp.pc.close();
        vp.audioEl.srcObject = null;
        this.voicePeers.delete(pid);
      }
    }

    if (this.micActive && this.localStream) {
      for (const p of list) {
        if (p.id === this.playerId) continue;
        if (!this.voicePeers.has(p.id)) {
          const vp = this.getOrCreatePeer(p.id);
          void this.ensureLocalTracksOnPeer(vp);
        }
      }
    }
    this.emitVoiceStatus();
  }

  private async ensureLocalTracksOnPeer(vp: VoicePeer): Promise<void> {
    if (!this.localStream) return;
    const transceivers = vp.pc.getTransceivers();
    let changed = false;

    for (const track of this.localStream.getAudioTracks()) {
      const audioTx = transceivers.find(
        (tx) =>
          tx.receiver.track?.kind === 'audio' ||
          tx.sender.track?.kind === 'audio' ||
          tx.sender.track === null
      );
      if (audioTx) {
        if (audioTx.sender.track !== track) {
          await audioTx.sender.replaceTrack(track);
          changed = true;
        }
        if (audioTx.direction !== 'sendrecv') {
          audioTx.direction = 'sendrecv';
          changed = true;
        }
      } else {
        vp.pc.addTrack(track, this.localStream);
        changed = true;
      }
    }

    if (changed && vp.pc.signalingState === 'stable') {
      await this.initiatePeer(vp.peerId);
    }
  }

  private attachOrUpdateAudioRouting(vp: VoicePeer): void {
    if (!vp.remoteStream) return;
    if (vp.audioEl.srcObject !== vp.remoteStream) {
      vp.audioEl.srcObject = vp.remoteStream;
    }
    vp.audioEl.play().catch(() => {});

    if (this.audioCtx && this.audioCtx.state === 'running' && !vp.gainNode) {
      try {
        const src = this.audioCtx.createMediaStreamSource(vp.remoteStream);
        const gain = this.audioCtx.createGain();
        src.connect(gain);
        gain.connect(this.audioCtx.destination);
        vp.gainNode = gain;
        vp.audioEl.muted = true;
      } catch {
        vp.audioEl.muted = vp.blocked;
      }
    } else if (!vp.gainNode) {
      vp.audioEl.muted = vp.blocked;
    }
  }

  private getOrCreatePeer(peerId: string): VoicePeer {
    const existing = this.voicePeers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    const audioEl = new Audio();
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');

    const vp: VoicePeer = {
      peerId,
      pc,
      audioEl,
      remoteStream: null,
      volume: 1,
      blocked: false,
      makingOffer: false,
      ignoreOffer: false,
      hasRemoteAudio: false,
      pendingIce: [],
      lastDistance: null,
      lastGain: 1,
    };

    pc.onicecandidate = (e) => {
      if (e.candidate && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc_signal',
            toId: peerId,
            signalType: 'ice',
            data: e.candidate,
          })
        );
      }
    };

    pc.onconnectionstatechange = () => {
      this.emitVoiceStatus();
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      vp.remoteStream = stream;
      vp.hasRemoteAudio = true;
      this.attachOrUpdateAudioRouting(vp);
      this.applyPeerGain(vp, vp.lastGain);
      this.emitVoiceStatus();
    };

    this.voicePeers.set(peerId, vp);
    return vp;
  }

  private async initiatePeer(peerId: string): Promise<void> {
    const vp = this.getOrCreatePeer(peerId);
    if (vp.makingOffer) return;
    try {
      vp.makingOffer = true;
      const offer = await vp.pc.createOffer();
      if (vp.pc.signalingState !== 'stable') return;
      await vp.pc.setLocalDescription(offer);
      this.ws?.send(
        JSON.stringify({
          type: 'rtc_signal',
          toId: peerId,
          signalType: 'offer',
          data: vp.pc.localDescription,
        })
      );
    } finally {
      vp.makingOffer = false;
    }
  }

  private async handleRtcSignal(msg: {
    fromId: string;
    signalType: 'offer' | 'answer' | 'ice';
    data: RTCSessionDescriptionInit | RTCIceCandidateInit;
  }): Promise<void> {
    const vp = this.getOrCreatePeer(msg.fromId);
    const polite = this.playerId > msg.fromId;

    if (msg.signalType === 'offer') {
      const offerCollision = vp.makingOffer || vp.pc.signalingState !== 'stable';
      vp.ignoreOffer = !polite && offerCollision;
      if (vp.ignoreOffer) return;

      await vp.pc.setRemoteDescription(
        new RTCSessionDescription(msg.data as RTCSessionDescriptionInit)
      );
      await this.flushPendingIce(vp);

      if (this.micActive && this.localStream) {
        const transceivers = vp.pc.getTransceivers();
        for (const track of this.localStream.getAudioTracks()) {
          const audioTx = transceivers.find(
            (tx) =>
              tx.receiver.track?.kind === 'audio' ||
              tx.sender.track?.kind === 'audio' ||
              tx.sender.track === null
          );
          if (audioTx) {
            if (audioTx.sender.track !== track) {
              await audioTx.sender.replaceTrack(track);
            }
            audioTx.direction = 'sendrecv';
          } else {
            vp.pc.addTrack(track, this.localStream);
          }
        }
      }

      const answer = await vp.pc.createAnswer();
      await vp.pc.setLocalDescription(answer);
      this.ws?.send(
        JSON.stringify({
          type: 'rtc_signal',
          toId: msg.fromId,
          signalType: 'answer',
          data: vp.pc.localDescription,
        })
      );
    } else if (msg.signalType === 'answer') {
      if (vp.pc.signalingState === 'have-local-offer') {
        await vp.pc.setRemoteDescription(
          new RTCSessionDescription(msg.data as RTCSessionDescriptionInit)
        );
        await this.flushPendingIce(vp);
      }
    } else if (msg.signalType === 'ice') {
      const candidate = msg.data as RTCIceCandidateInit;
      if (!vp.pc.remoteDescription) {
        vp.pendingIce.push(candidate);
      } else {
        try {
          await vp.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore malformed candidate
        }
      }
    }
  }

  private async flushPendingIce(vp: VoicePeer): Promise<void> {
    while (vp.pendingIce.length > 0) {
      const c = vp.pendingIce.shift()!;
      try {
        await vp.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private applyPeerGain(vp: VoicePeer, atten: number): void {
    vp.lastGain = atten;
    const finalGain = vp.blocked ? 0 : Math.max(0, Math.min(1, atten * vp.volume));

    if (vp.gainNode && this.audioCtx && this.audioCtx.state === 'running') {
      vp.gainNode.gain.setTargetAtTime(finalGain, this.audioCtx.currentTime, 0.04);
      vp.audioEl.muted = true;
    } else {
      vp.audioEl.muted = vp.blocked;
      vp.audioEl.volume = finalGain;
    }
  }

  private updateProximityAudio(state: VillageState): void {
    const me = state.players[this.playerId];
    if (!me) return;
    const maxDist = 480;
    for (const [peerId, vp] of this.voicePeers.entries()) {
      const other = state.players[peerId];
      if (!other) {
        vp.lastDistance = null;
        this.applyPeerGain(vp, 0);
        continue;
      }
      const dist = Math.hypot(me.x - other.x, me.y - other.y);
      vp.lastDistance = Math.round(dist);
      const atten = dist >= maxDist ? 0 : Math.pow(1 - dist / maxDist, 1.4);
      this.applyPeerGain(vp, atten);
    }
    this.emitVoiceStatus();
  }

  private emitVoiceStatus(): void {
    if (!this.callbacks.onVoiceStatus) return;
    const list: VoicePeerDebug[] = Array.from(this.voicePeers.values()).map((vp) => ({
      peerId: vp.peerId,
      connectionState: vp.pc.connectionState,
      hasRemoteAudio: vp.hasRemoteAudio,
      distance: vp.lastDistance,
      gain: Math.round(vp.lastGain * 100),
    }));
    this.callbacks.onVoiceStatus(list);
  }

  disconnect(): void {
    this.intentionalDisconnect = true;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const vp of this.voicePeers.values()) {
      vp.pc.close();
      vp.audioEl.srcObject = null;
    }
    this.voicePeers.clear();
    this.knownPeers = [];
    this.micActive = false;
  }

  isMicActive(): boolean {
    return this.micActive;
  }
}
