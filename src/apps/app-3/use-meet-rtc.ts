"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UserProfile } from "@/lib/types";

export interface MeetPeerMeta {
  clientId: string;
  name: string;
  color: string;
  avatarDataUrl?: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  screenTrackId?: string | null;
}

export interface RemotePeerView {
  meta: MeetPeerMeta;
  cameraStream: MediaStream | null;
  screenStream: MediaStream | null;
  audioStream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
}

export interface MeetChatMessage {
  id: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: number;
  isMine: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" }
];

/**
 * Configura o sender WebRTC para NUNCA reduzir a resolução (maintain-resolution)
 * e libera bitrate de rede local (LAN): 25 Mbps na tela e 8 Mbps na câmera.
 */
async function applyMaxQualitySender(
  sender: RTCRtpSender,
  kind: "audio" | "camera" | "screen"
): Promise<void> {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    if (kind === "audio") {
      params.encodings[0].maxBitrate = 192_000;
    } else if (kind === "screen") {
      params.degradationPreference = "maintain-resolution";
      params.encodings[0].maxBitrate = 25_000_000;
      params.encodings[0].maxFramerate = 60;
      params.encodings[0].scaleResolutionDownBy = 1;
    } else {
      params.degradationPreference = "maintain-resolution";
      params.encodings[0].maxBitrate = 8_000_000;
      params.encodings[0].maxFramerate = 30;
      params.encodings[0].scaleResolutionDownBy = 1;
    }
    await sender.setParameters(params);
  } catch {
    // alguns navegadores ignoram campos opcionais
  }
}

/**
 * Ajusta o SDP para começar já em bitrate alto na LAN (evita o encoder do Chrome
 * iniciar borrado em 300 kbps e demorar para subir).
 */
function boostSdpForLan(sdp: string | undefined): string | undefined {
  if (!sdp) return sdp;
  const lines = sdp.split("\r\n");
  const out: string[] = [];
  let inVideo = false;
  let hasBandwidth = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("m=")) {
      inVideo = line.startsWith("m=video");
      hasBandwidth = false;
      out.push(line);
      continue;
    }
    if (inVideo && line.startsWith("b=AS:")) {
      hasBandwidth = true;
      out.push("b=AS:25000");
      continue;
    }
    if (inVideo && line.startsWith("c=IN") && !hasBandwidth) {
      out.push(line);
      out.push("b=AS:25000");
      hasBandwidth = true;
      continue;
    }
    if (inVideo && line.startsWith("a=fmtp:")) {
      if (!line.includes("x-google-max-bitrate")) {
        out.push(`${line};x-google-min-bitrate=4000;x-google-start-bitrate=10000;x-google-max-bitrate=25000`);
        continue;
      }
    }
    out.push(line);
  }
  return out.join("\r\n");
}

export function generateRoomCode(): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const part = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `thk-${part(4)}-${part(3)}`;
}

export function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("://") || trimmed.includes("?room=")) {
      const url = new URL(trimmed.startsWith("http") ? trimmed : `https://local/${trimmed.replace(/^\/+/, "")}`);
      const room = url.searchParams.get("room");
      if (room) return room.trim().toLowerCase().slice(0, 40);
    }
  } catch {
    // segue como código direto
  }
  return trimmed.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
}

interface PeerRuntime {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  polite: boolean;
  pendingIce: RTCIceCandidateInit[];
  audioSender: RTCRtpSender | null;
  cameraSender: RTCRtpSender | null;
  screenVideoSender: RTCRtpSender | null;
  screenAudioSender: RTCRtpSender | null;
  remoteVideoTracks: Map<string, MediaStreamTrack>;
  remoteAudioTracks: Map<string, MediaStreamTrack>;
}

export interface MeetDeviceOption {
  deviceId: string;
  label: string;
}

export interface MeetAudioSettings {
  noiseSuppression: boolean;
  voiceIsolation: boolean;
  echoCancellation: boolean;
}

export type ScreenResolutionPreset = "native" | "4k" | "1440p" | "1080p" | "720p";

export interface ScreenShareConfig {
  withAudio: boolean;
  resolution: ScreenResolutionPreset;
  fps: 30 | 60;
}

const MEET_PREFS_KEY = "thistak_meet_prefs_v1";

interface SavedMeetPrefs {
  micOn?: boolean;
  camOn?: boolean;
  selectedMicId?: string;
  selectedCamId?: string;
  selectedSpeakerId?: string;
  audioSettings?: Partial<MeetAudioSettings>;
  screenConfig?: Partial<ScreenShareConfig>;
}

function loadMeetPrefs(): SavedMeetPrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MEET_PREFS_KEY);
    return raw ? (JSON.parse(raw) as SavedMeetPrefs) : {};
  } catch {
    return {};
  }
}

function saveMeetPrefs(next: SavedMeetPrefs): void {
  if (typeof window === "undefined") return;
  try {
    const prev = loadMeetPrefs();
    window.localStorage.setItem(MEET_PREFS_KEY, JSON.stringify({ ...prev, ...next }));
  } catch {
    // ignora
  }
}

export function useMeetRtc(profile: UserProfile) {
  const clientIdRef = useRef<string>(
    typeof window !== "undefined"
      ? `meet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
      : "meet-ssr"
  );

  const saved = useRef<SavedMeetPrefs>(loadMeetPrefs());
  const [inCall, setInCall] = useState(false);
  const [roomId, setRoomId] = useState<string>("");
  const [micOn, setMicOn] = useState<boolean>(saved.current.micOn ?? true);
  const [camOn, setCamOn] = useState<boolean>(saved.current.camOn ?? true);
  const [screenOn, setScreenOn] = useState(false);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<RemotePeerView[]>([]);
  const [messages, setMessages] = useState<MeetChatMessage[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [screenInfo, setScreenInfo] = useState<string | null>(null);
  const [microphones, setMicrophones] = useState<MeetDeviceOption[]>([]);
  const [cameras, setCameras] = useState<MeetDeviceOption[]>([]);
  const [speakers, setSpeakers] = useState<MeetDeviceOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>(saved.current.selectedMicId || "");
  const [selectedCamId, setSelectedCamId] = useState<string>(saved.current.selectedCamId || "");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(
    saved.current.selectedSpeakerId || ""
  );
  const [audioSettings, setAudioSettings] = useState<MeetAudioSettings>({
    noiseSuppression: saved.current.audioSettings?.noiseSuppression ?? true,
    voiceIsolation: saved.current.audioSettings?.voiceIsolation ?? true,
    echoCancellation: saved.current.audioSettings?.echoCancellation ?? true
  });
  const [screenConfig, setScreenConfig] = useState<ScreenShareConfig>({
    withAudio: saved.current.screenConfig?.withAudio ?? true,
    resolution: saved.current.screenConfig?.resolution ?? "native",
    fps: saved.current.screenConfig?.fps === 30 ? 30 : 60
  });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const rawMicTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioSettingsRef = useRef(audioSettings);
  audioSettingsRef.current = audioSettings;
  const selectedMicRef = useRef(selectedMicId);
  selectedMicRef.current = selectedMicId;
  const selectedCamRef = useRef(selectedCamId);
  selectedCamRef.current = selectedCamId;

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics: MeetDeviceOption[] = [];
      const cams: MeetDeviceOption[] = [];
      const spks: MeetDeviceOption[] = [];
      list.forEach((d, idx) => {
        if (d.kind === "audioinput") {
          mics.push({ deviceId: d.deviceId, label: d.label || `Microfone ${mics.length + 1}` });
        } else if (d.kind === "videoinput") {
          cams.push({ deviceId: d.deviceId, label: d.label || `Câmera ${cams.length + 1}` });
        } else if (d.kind === "audiooutput") {
          spks.push({ deviceId: d.deviceId, label: d.label || `Saída ${spks.length + 1 || idx + 1}` });
        }
      });
      setMicrophones(mics);
      setCameras(cams);
      setSpeakers(spks);
      if (!selectedMicRef.current && mics[0]) setSelectedMicId(mics[0].deviceId);
      if (!selectedCamRef.current && cams[0]) setSelectedCamId(cams[0].deviceId);
      if (spks[0]) setSelectedSpeakerId((prev) => prev || spks[0].deviceId);
    } catch {
      // ignora
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    if (typeof navigator === "undefined" || !navigator.mediaDevices) return;
    const onChange = () => void refreshDevices();
    navigator.mediaDevices.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices.removeEventListener?.("devicechange", onChange);
  }, [refreshDevices]);

  /** Aplica filtro vocal via Web Audio API quando Isolamento de Voz está ativo. */
  const buildProcessedAudioTrack = useCallback((rawTrack: MediaStreamTrack, isolateVoice: boolean): MediaStreamTrack => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    rawMicTrackRef.current = rawTrack;
    if (!isolateVoice || typeof AudioContext === "undefined") {
      return rawTrack;
    }
    try {
      const ctx = new AudioContext({ sampleRate: 48000 });
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(new MediaStream([rawTrack]));
      // Corta graves de vento/ar/mesa (< 90Hz) e chiados agudos (> 7.2kHz) preservando clareza vocal
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 90;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 7200;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -28;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.12;
      const dest = ctx.createMediaStreamDestination();
      src.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(comp);
      comp.connect(dest);
      const processed = dest.stream.getAudioTracks()[0];
      if (processed) {
        processed.enabled = rawTrack.enabled;
        return processed;
      }
    } catch {
      // fallback para trilha original
    }
    return rawTrack;
  }, []);

  const roomIdRef = useRef<string>("");
  const micOnRef = useRef<boolean>(saved.current.micOn ?? true);
  const camOnRef = useRef<boolean>(saved.current.camOn ?? true);
  const screenOnRef = useRef(false);
  const screenConfigRef = useRef(screenConfig);
  screenConfigRef.current = screenConfig;
  const localCamRef = useRef<MediaStream | null>(null);
  const localScreenRef = useRef<MediaStream | null>(null);
  const peersMetaRef = useRef<Map<string, MeetPeerMeta>>(new Map());
  const peersRtcRef = useRef<Map<string, PeerRuntime>>(new Map());
  const esRef = useRef<EventSource | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const postSignal = useCallback((payload: Record<string, unknown>) => {
    const rid = roomIdRef.current;
    if (!rid) return;
    void fetch("/api/meet-signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: rid,
        clientId: clientIdRef.current,
        ...payload
      })
    }).catch(() => {});
  }, []);

  const rebuildRemoteViews = useCallback(() => {
    const views: RemotePeerView[] = [];
    peersMetaRef.current.forEach((meta, pid) => {
      const rt = peersRtcRef.current.get(pid);
      let cameraStream: MediaStream | null = null;
      let screenStream: MediaStream | null = null;
      let audioStream: MediaStream | null = null;

      if (rt) {
        const videoTracks = Array.from(rt.remoteVideoTracks.values()).filter(
          (t) => t.readyState === "live"
        );
        const audioTracks = Array.from(rt.remoteAudioTracks.values()).filter(
          (t) => t.readyState === "live"
        );

        if (audioTracks.length > 0) {
          audioStream = new MediaStream(audioTracks);
        }

        const screenId = meta.screenTrackId;
        let screenTrack: MediaStreamTrack | null = null;
        let camTrack: MediaStreamTrack | null = null;

        if (meta.screenOn && screenId) {
          screenTrack = videoTracks.find((t) => t.id === screenId) || null;
        }
        if (meta.screenOn && !screenTrack && videoTracks.length >= 2) {
          screenTrack = videoTracks[videoTracks.length - 1];
        }
        camTrack = videoTracks.find((t) => t !== screenTrack) || null;

        if (screenTrack) screenStream = new MediaStream([screenTrack]);
        if (camTrack) cameraStream = new MediaStream([camTrack]);
      }

      views.push({
        meta,
        cameraStream,
        screenStream,
        audioStream,
        connectionState: rt?.pc.connectionState ?? "new"
      });
    });
    setRemotePeers(views);
  }, []);

  const announceState = useCallback(
    (kind: "join" | "state" = "state") => {
      const screenTrack = localScreenRef.current?.getVideoTracks()[0] || null;
      postSignal({
        type: kind,
        name: profileRef.current.name,
        color: profileRef.current.color,
        avatarDataUrl: profileRef.current.avatarDataUrl || "",
        micOn: micOnRef.current,
        camOn: camOnRef.current,
        screenOn: screenOnRef.current,
        screenTrackId: screenTrack ? screenTrack.id : null
      });
    },
    [postSignal]
  );

  const attachLocalTracksToPeer = useCallback(async (rt: PeerRuntime) => {
    const camStream = localCamRef.current;
    if (camStream) {
      const audioTrack = camStream.getAudioTracks()[0];
      if (audioTrack && !rt.audioSender) {
        rt.audioSender = rt.pc.addTrack(audioTrack, camStream);
        await applyMaxQualitySender(rt.audioSender, "audio");
      }
      const videoTrack = camStream.getVideoTracks()[0];
      if (videoTrack && !rt.cameraSender) {
        if ("contentHint" in videoTrack) videoTrack.contentHint = "motion";
        rt.cameraSender = rt.pc.addTrack(videoTrack, camStream);
        await applyMaxQualitySender(rt.cameraSender, "camera");
      }
    }

    const screenStream = localScreenRef.current;
    if (screenStream) {
      const sVideo = screenStream.getVideoTracks()[0];
      if (sVideo && !rt.screenVideoSender) {
        if ("contentHint" in sVideo) sVideo.contentHint = "detail";
        rt.screenVideoSender = rt.pc.addTrack(sVideo, screenStream);
        await applyMaxQualitySender(rt.screenVideoSender, "screen");
      }
      const sAudio = screenStream.getAudioTracks()[0];
      if (sAudio && !rt.screenAudioSender) {
        rt.screenAudioSender = rt.pc.addTrack(sAudio, screenStream);
        await applyMaxQualitySender(rt.screenAudioSender, "audio");
      }
    }
  }, []);

  const getOrCreatePeer = useCallback(
    (targetId: string): PeerRuntime => {
      const existing = peersRtcRef.current.get(targetId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const rt: PeerRuntime = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        polite: clientIdRef.current < targetId,
        pendingIce: [],
        audioSender: null,
        cameraSender: null,
        screenVideoSender: null,
        screenAudioSender: null,
        remoteVideoTracks: new Map(),
        remoteAudioTracks: new Map()
      };
      peersRtcRef.current.set(targetId, rt);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          postSignal({ type: "ice", targetClientId: targetId, candidate: ev.candidate.toJSON() });
        }
      };

      pc.onnegotiationneeded = async () => {
        try {
          rt.makingOffer = true;
          const offer = await pc.createOffer();
          const boosted: RTCSessionDescriptionInit = {
            type: offer.type,
            sdp: boostSdpForLan(offer.sdp)
          };
          await pc.setLocalDescription(boosted);
          postSignal({
            type: "offer",
            targetClientId: targetId,
            sdp: pc.localDescription
          });
        } catch {
          // ignora corrida durante teardown
        } finally {
          rt.makingOffer = false;
        }
      };

      pc.ontrack = (ev) => {
        const track = ev.track;
        if (track.kind === "video") {
          rt.remoteVideoTracks.set(track.id, track);
        } else if (track.kind === "audio") {
          rt.remoteAudioTracks.set(track.id, track);
        }
        track.onended = () => {
          rt.remoteVideoTracks.delete(track.id);
          rt.remoteAudioTracks.delete(track.id);
          rebuildRemoteViews();
        };
        rebuildRemoteViews();
      };

      pc.onconnectionstatechange = () => {
        rebuildRemoteViews();
      };

      void attachLocalTracksToPeer(rt);
      return rt;
    },
    [attachLocalTracksToPeer, postSignal, rebuildRemoteViews]
  );

  const removePeer = useCallback(
    (peerId: string) => {
      const rt = peersRtcRef.current.get(peerId);
      if (rt) {
        rt.pc.close();
        peersRtcRef.current.delete(peerId);
      }
      peersMetaRef.current.delete(peerId);
      rebuildRemoteViews();
    },
    [rebuildRemoteViews]
  );

  /** Inicializa preview local da câmera/microfone em Full HD (ou fallback seguro). */
  const initLocalMedia = useCallback(
    async (
      wantMic = true,
      wantCam = true,
      opts?: { forceReload?: boolean; micId?: string; camId?: string; audio?: MeetAudioSettings }
    ) => {
      setMediaError(null);
      if (typeof window !== "undefined" && !window.isSecureContext) {
        setMediaError(
          "Conexão não segura (HTTP). Para liberar câmera e microfone na rede local, inicie com 'npm run dev:https' e acesse via https://."
        );
        return null;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError("Seu navegador não suporta acesso a câmera/microfone nesta aba.");
        return null;
      }

      if (localCamRef.current && !opts?.forceReload) {
        localCamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = wantMic;
        });
        localCamRef.current.getVideoTracks().forEach((t) => {
          t.enabled = wantCam;
        });
        return localCamRef.current;
      }

      const aCfg = opts?.audio || audioSettingsRef.current;
      const micId = opts?.micId !== undefined ? opts.micId : selectedMicRef.current;
      const camId = opts?.camId !== undefined ? opts.camId : selectedCamRef.current;

      const audioConstraints: MediaTrackConstraints & { voiceIsolation?: boolean } = {
        deviceId: micId ? { exact: micId } : undefined,
        echoCancellation: aCfg.echoCancellation || aCfg.voiceIsolation,
        noiseSuppression: aCfg.noiseSuppression || aCfg.voiceIsolation,
        autoGainControl: true,
        sampleRate: 48000,
        voiceIsolation: aCfg.voiceIsolation
      };

      const videoConstraints: MediaTrackConstraints = {
        deviceId: camId ? { exact: camId } : undefined,
        width: { ideal: 1920, min: 1280 },
        height: { ideal: 1080, min: 720 },
        frameRate: { ideal: 30, max: 60 }
      };

      try {
        // Só pede vídeo ao hardware se wantCam estiver ligado (nunca acende o LED à toa)
        const rawStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: wantCam ? videoConstraints : false
        });

        // Para trilhas antigas se for reload
        if (opts?.forceReload) {
          rawMicTrackRef.current?.stop();
          localCamRef.current?.getTracks().forEach((t) => t.stop());
        }

        const rawAudio = rawStream.getAudioTracks()[0];
        const finalAudio = rawAudio
          ? buildProcessedAudioTrack(rawAudio, aCfg.voiceIsolation)
          : null;
        if (finalAudio) finalAudio.enabled = wantMic;

        const videoTrack = wantCam ? rawStream.getVideoTracks()[0] || null : null;
        if (videoTrack) {
          videoTrack.enabled = true;
          if ("contentHint" in videoTrack) videoTrack.contentHint = "motion";
        }

        const composed = new MediaStream(
          [finalAudio, videoTrack].filter((t): t is MediaStreamTrack => Boolean(t))
        );
        localCamRef.current = composed;
        setLocalCameraStream(composed);

        // Atualiza tracks ao vivo nos peers já conectados sem derrubar a chamada
        for (const rt of peersRtcRef.current.values()) {
          if (finalAudio) {
            if (rt.audioSender) await rt.audioSender.replaceTrack(finalAudio);
            else rt.audioSender = rt.pc.addTrack(finalAudio, composed);
            await applyMaxQualitySender(rt.audioSender, "audio");
          }
          if (videoTrack) {
            if (rt.cameraSender) await rt.cameraSender.replaceTrack(videoTrack);
            else rt.cameraSender = rt.pc.addTrack(videoTrack, composed);
            await applyMaxQualitySender(rt.cameraSender, "camera");
          } else if (rt.cameraSender) {
            await rt.cameraSender.replaceTrack(null);
          }
        }

        void refreshDevices();
        return composed;
      } catch {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: false
          });
          if (opts?.forceReload) {
            rawMicTrackRef.current?.stop();
            localCamRef.current?.getTracks().forEach((t) => t.stop());
          }
          const rawAudio = audioOnly.getAudioTracks()[0];
          const finalAudio = rawAudio
            ? buildProcessedAudioTrack(rawAudio, aCfg.voiceIsolation)
            : null;
          if (finalAudio) finalAudio.enabled = wantMic;
          const composed = new MediaStream(finalAudio ? [finalAudio] : []);
          localCamRef.current = composed;
          setLocalCameraStream(composed);
          camOnRef.current = false;
          setCamOn(false);
          for (const rt of peersRtcRef.current.values()) {
            if (finalAudio && rt.audioSender) await rt.audioSender.replaceTrack(finalAudio);
          }
          void refreshDevices();
          return composed;
        } catch {
          setMediaError("Permita acesso ao microfone/câmera no navegador ou verifique se está em HTTPS.");
          return null;
        }
      }
    },
    [buildProcessedAudioTrack, refreshDevices]
  );

  const selectMicrophone = useCallback(
    async (deviceId: string) => {
      setSelectedMicId(deviceId);
      selectedMicRef.current = deviceId;
      saveMeetPrefs({ selectedMicId: deviceId });
      if (localCamRef.current) {
        await initLocalMedia(micOnRef.current, camOnRef.current, { forceReload: true, micId: deviceId });
      }
    },
    [initLocalMedia]
  );

  const selectCamera = useCallback(
    async (deviceId: string) => {
      setSelectedCamId(deviceId);
      selectedCamRef.current = deviceId;
      saveMeetPrefs({ selectedCamId: deviceId });
      if (localCamRef.current) {
        await initLocalMedia(micOnRef.current, camOnRef.current, { forceReload: true, camId: deviceId });
      }
    },
    [initLocalMedia]
  );

  const selectSpeaker = useCallback((deviceId: string) => {
    setSelectedSpeakerId(deviceId);
    saveMeetPrefs({ selectedSpeakerId: deviceId });
  }, []);

  const updateAudioSettings = useCallback(
    async (partial: Partial<MeetAudioSettings>) => {
      const next = { ...audioSettingsRef.current, ...partial };
      setAudioSettings(next);
      audioSettingsRef.current = next;
      saveMeetPrefs({ audioSettings: next });
      if (localCamRef.current) {
        await initLocalMedia(micOnRef.current, camOnRef.current, { forceReload: true, audio: next });
      }
    },
    [initLocalMedia]
  );

  const updateScreenConfig = useCallback((partial: Partial<ScreenShareConfig>) => {
    setScreenConfig((prev) => {
      const next = { ...prev, ...partial };
      screenConfigRef.current = next;
      saveMeetPrefs({ screenConfig: next });
      return next;
    });
  }, []);

  const stopAllMedia = useCallback(() => {
    rawMicTrackRef.current?.stop();
    rawMicTrackRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    localCamRef.current?.getTracks().forEach((t) => t.stop());
    localCamRef.current = null;
    setLocalCameraStream(null);

    localScreenRef.current?.getTracks().forEach((t) => t.stop());
    localScreenRef.current = null;
    setLocalScreenStream(null);
    screenOnRef.current = false;
    setScreenOn(false);
    setScreenInfo(null);
  }, []);

  const joinRoom = useCallback(
    async (rawCode: string) => {
      const code = extractRoomCode(rawCode) || generateRoomCode();
      await initLocalMedia(micOnRef.current, camOnRef.current);

      roomIdRef.current = code;
      setRoomId(code);
      setInCall(true);
      setMessages([]);
      peersMetaRef.current.clear();
      setRemotePeers([]);

      const es = new EventSource(
        `/api/meet-signal?room=${encodeURIComponent(code)}&clientId=${encodeURIComponent(clientIdRef.current)}`
      );
      esRef.current = es;

      es.onmessage = async (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type?: string;
            peers?: MeetPeerMeta[];
            participant?: MeetPeerMeta;
            clientId?: string;
            fromClientId?: string;
            sdp?: RTCSessionDescriptionInit;
            candidate?: RTCIceCandidateInit;
            id?: string;
            authorName?: string;
            authorColor?: string;
            text?: string;
            createdAt?: number;
          };

          if (msg.type === "peers" && Array.isArray(msg.peers)) {
            for (const p of msg.peers) {
              peersMetaRef.current.set(p.clientId, p);
              getOrCreatePeer(p.clientId);
            }
            rebuildRemoteViews();
          } else if ((msg.type === "join" || msg.type === "state") && msg.participant) {
            peersMetaRef.current.set(msg.participant.clientId, msg.participant);
            getOrCreatePeer(msg.participant.clientId);
            rebuildRemoteViews();
          } else if (msg.type === "leave" && msg.clientId) {
            removePeer(msg.clientId);
          } else if ((msg.type === "offer" || msg.type === "answer") && msg.fromClientId && msg.sdp) {
            const rt = getOrCreatePeer(msg.fromClientId);
            const offerCollision =
              msg.sdp.type === "offer" &&
              (rt.makingOffer || rt.pc.signalingState !== "stable");
            rt.ignoreOffer = !rt.polite && offerCollision;
            if (rt.ignoreOffer) return;

            await rt.pc.setRemoteDescription({
              type: msg.sdp.type,
              sdp: boostSdpForLan(msg.sdp.sdp)
            });

            // Drena todos os candidatos ICE locais que chegaram antes do SDP (essencial na LAN!)
            if (rt.pendingIce.length > 0) {
              const queued = rt.pendingIce.splice(0, rt.pendingIce.length);
              for (const cand of queued) {
                try {
                  await rt.pc.addIceCandidate(cand);
                } catch {
                  // ignora candidato expirado
                }
              }
            }

            if (msg.sdp.type === "offer") {
              const answer = await rt.pc.createAnswer();
              await rt.pc.setLocalDescription({
                type: answer.type,
                sdp: boostSdpForLan(answer.sdp)
              });
              postSignal({
                type: "answer",
                targetClientId: msg.fromClientId,
                sdp: rt.pc.localDescription
              });
            }
          } else if (msg.type === "ice" && msg.fromClientId && msg.candidate) {
            const rt = getOrCreatePeer(msg.fromClientId);
            if (!rt.pc.remoteDescription) {
              rt.pendingIce.push(msg.candidate);
            } else {
              try {
                await rt.pc.addIceCandidate(msg.candidate);
              } catch {
                if (!rt.ignoreOffer) {
                  // ignora candidato tardio
                }
              }
            }
          } else if (msg.type === "chat" && msg.text) {
            setMessages((prev) => [
              ...prev,
              {
                id: msg.id || `m-${Date.now()}`,
                authorName: msg.authorName || "Participante",
                authorColor: msg.authorColor || "#38bdf8",
                text: msg.text!,
                createdAt: msg.createdAt || Date.now(),
                isMine: false
              }
            ]);
          }
        } catch {
          // ignora evento malformado
        }
      };

      announceState("join");
    },
    [announceState, getOrCreatePeer, initLocalMedia, postSignal, rebuildRemoteViews, removePeer]
  );

  const leaveRoom = useCallback(() => {
    if (roomIdRef.current) {
      postSignal({ type: "leave" });
    }
    esRef.current?.close();
    esRef.current = null;
    peersRtcRef.current.forEach((rt) => rt.pc.close());
    peersRtcRef.current.clear();
    peersMetaRef.current.clear();
    roomIdRef.current = "";
    setRemotePeers([]);
    setInCall(false);
    stopAllMedia();
  }, [postSignal, stopAllMedia]);

  const toggleMic = useCallback(() => {
    const next = !micOnRef.current;
    micOnRef.current = next;
    setMicOn(next);
    saveMeetPrefs({ micOn: next });
    localCamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    if (roomIdRef.current) announceState("state");
  }, [announceState]);

  const toggleCam = useCallback(async () => {
    const next = !camOnRef.current;
    camOnRef.current = next;
    setCamOn(next);
    saveMeetPrefs({ camOn: next });

    if (!next) {
      // Desliga o hardware da webcam de verdade (apaga o LED imediatamente)
      if (localCamRef.current) {
        for (const vt of localCamRef.current.getVideoTracks()) {
          vt.stop();
          localCamRef.current.removeTrack(vt);
        }
        const audioOnly = new MediaStream(localCamRef.current.getAudioTracks());
        localCamRef.current = audioOnly;
        setLocalCameraStream(audioOnly);
      }
      for (const rt of peersRtcRef.current.values()) {
        if (rt.cameraSender) {
          try {
            await rt.cameraSender.replaceTrack(null);
          } catch {
            // ignora
          }
        }
      }
      if (roomIdRef.current) announceState("state");
      return;
    }

    // Reativa a webcam sob demanda em Full HD
    if (typeof window !== "undefined" && !window.isSecureContext) {
      camOnRef.current = false;
      setCamOn(false);
      return;
    }
    try {
      const camId = selectedCamRef.current;
      const vidStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          deviceId: camId ? { exact: camId } : undefined,
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          frameRate: { ideal: 30, max: 60 }
        }
      });
      const newVideoTrack = vidStream.getVideoTracks()[0];
      if (!newVideoTrack) return;
      if ("contentHint" in newVideoTrack) newVideoTrack.contentHint = "motion";

      const existingAudio = localCamRef.current?.getAudioTracks() || [];
      const composed = new MediaStream([...existingAudio, newVideoTrack]);
      localCamRef.current = composed;
      setLocalCameraStream(composed);

      for (const rt of peersRtcRef.current.values()) {
        if (rt.cameraSender) {
          await rt.cameraSender.replaceTrack(newVideoTrack);
        } else {
          rt.cameraSender = rt.pc.addTrack(newVideoTrack, composed);
        }
        await applyMaxQualitySender(rt.cameraSender, "camera");
      }
      void refreshDevices();
      if (roomIdRef.current) announceState("state");
    } catch {
      camOnRef.current = false;
      setCamOn(false);
      saveMeetPrefs({ camOn: false });
      setMediaError("Não foi possível reativar a câmera.");
    }
  }, [announceState, refreshDevices]);

  const stopScreenShare = useCallback(() => {
    const stream = localScreenRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      localScreenRef.current = null;
    }
    peersRtcRef.current.forEach((rt) => {
      if (rt.screenVideoSender) {
        try {
          rt.pc.removeTrack(rt.screenVideoSender);
        } catch {
          // ignora
        }
        rt.screenVideoSender = null;
      }
      if (rt.screenAudioSender) {
        try {
          rt.pc.removeTrack(rt.screenAudioSender);
        } catch {
          // ignora
        }
        rt.screenAudioSender = null;
      }
    });
    screenOnRef.current = false;
    setScreenOn(false);
    setLocalScreenStream(null);
    setScreenInfo(null);
    if (roomIdRef.current) announceState("state");
  }, [announceState]);

  /** Compartilha a tela na resolução e opção de áudio escolhidas, sem degradar a chamada. */
  const startScreenShare = useCallback(
    async (override?: Partial<ScreenShareConfig>) => {
      if (screenOnRef.current) {
        stopScreenShare();
        return;
      }
      const cfg: ScreenShareConfig = { ...screenConfigRef.current, ...override };
      if (override) {
        setScreenConfig(cfg);
        screenConfigRef.current = cfg;
        saveMeetPrefs({ screenConfig: cfg });
      }
      try {
        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const nativeW =
          typeof window !== "undefined" ? Math.max(1920, Math.round(window.screen.width * dpr)) : 3840;
        const nativeH =
          typeof window !== "undefined" ? Math.max(1080, Math.round(window.screen.height * dpr)) : 2160;

        const targetDims: Record<ScreenResolutionPreset, { w: number; h: number }> = {
          native: { w: nativeW, h: nativeH },
          "4k": { w: 3840, h: 2160 },
          "1440p": { w: 2560, h: 1440 },
          "1080p": { w: 1920, h: 1080 },
          "720p": { w: 1280, h: 720 }
        };
        const { w, h } = targetDims[cfg.resolution] || targetDims.native;

        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: w, max: Math.max(w, 7680) },
            height: { ideal: h, max: Math.max(h, 4320) },
            frameRate: { ideal: cfg.fps, max: cfg.fps }
          },
          audio: cfg.withAudio
            ? {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
              }
            : false
        });
        const vTrack = displayStream.getVideoTracks()[0];
        if (!vTrack) return;
        if ("contentHint" in vTrack) vTrack.contentHint = "detail";

        const settings = vTrack.getSettings();
        const hasAudioTrack = displayStream.getAudioTracks().length > 0;
        if (settings.width && settings.height) {
          setScreenInfo(
            `${settings.width}×${settings.height}${settings.frameRate ? ` · ${Math.round(settings.frameRate)}fps` : ""}${hasAudioTrack ? " · Com áudio" : " · Sem áudio"}`
          );
        }

        vTrack.onended = () => {
          stopScreenShare();
        };

        localScreenRef.current = displayStream;
        screenOnRef.current = true;
        setScreenOn(true);
        setLocalScreenStream(displayStream);

        // Adiciona a trilha de tela dedicada a todos os peers conectados (mantém câmera ativa!)
        for (const rt of peersRtcRef.current.values()) {
          rt.screenVideoSender = rt.pc.addTrack(vTrack, displayStream);
          await applyMaxQualitySender(rt.screenVideoSender, "screen");
          const aTrack = displayStream.getAudioTracks()[0];
          if (aTrack && cfg.withAudio) {
            rt.screenAudioSender = rt.pc.addTrack(aTrack, displayStream);
            await applyMaxQualitySender(rt.screenAudioSender, "audio");
          }
        }

        announceState("state");
      } catch {
        // usuário cancelou o picker do navegador
      }
    },
    [announceState, stopScreenShare]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || !roomIdRef.current) return;
      const msg: MeetChatMessage = {
        id: `mine-${Date.now().toString(36)}`,
        authorName: profileRef.current.name,
        authorColor: profileRef.current.color,
        text: clean,
        createdAt: Date.now(),
        isMine: true
      };
      setMessages((prev) => [...prev, msg]);
      postSignal({
        type: "chat",
        name: profileRef.current.name,
        color: profileRef.current.color,
        text: clean
      });
    },
    [postSignal]
  );

  // Heartbeat enquanto está em chamada + cleanup ao desmontar
  useEffect(() => {
    if (!inCall) return;
    const hb = window.setInterval(() => announceState("state"), 12_000);
    const onUnload = () => {
      if (roomIdRef.current) {
        navigator.sendBeacon?.(
          "/api/meet-signal",
          new Blob(
            [JSON.stringify({ roomId: roomIdRef.current, clientId: clientIdRef.current, type: "leave" })],
            { type: "application/json" }
          )
        );
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.clearInterval(hb);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [announceState, inCall]);

  useEffect(() => {
    return () => {
      if (roomIdRef.current) {
        navigator.sendBeacon?.(
          "/api/meet-signal",
          new Blob(
            [JSON.stringify({ roomId: roomIdRef.current, clientId: clientIdRef.current, type: "leave" })],
            { type: "application/json" }
          )
        );
      }
      esRef.current?.close();
      peersRtcRef.current.forEach((rt) => rt.pc.close());
      localCamRef.current?.getTracks().forEach((t) => t.stop());
      localScreenRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return {
    inCall,
    roomId,
    micOn,
    camOn,
    screenOn,
    localCameraStream,
    localScreenStream,
    remotePeers,
    messages,
    mediaError,
    screenInfo,
    microphones,
    cameras,
    speakers,
    selectedMicId,
    selectedCamId,
    selectedSpeakerId,
    audioSettings,
    screenConfig,
    setSelectedSpeakerId: selectSpeaker,
    selectMicrophone,
    selectCamera,
    updateAudioSettings,
    updateScreenConfig,
    initLocalMedia,
    joinRoom,
    leaveRoom,
    toggleMic,
    toggleCam,
    startScreenShare,
    stopScreenShare,
    sendChatMessage
  };
}
