/* Hardware Bridge panel: real browser device APIs (Web Serial, MIDI, Bluetooth, Webcam, Mic,
   Gamepad, Orientation, Geolocation, Battery, WebSocket) with graceful degradation. */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useDialogA11y } from './dialog-a11y.ts';
import {
  pollGamepads, listenDeviceOrientation, openWebcam, openAudioInput, openWebSerial,
  openWebMidi, openWebBluetooth, openWebSocketBridge, watchGeolocation,
  bindFileDrop, bindClipboardPaste, getBatteryInfo, InputRecorder
} from './hardware-bridge.ts';

export function HardwareBridgePanel({ onClose, onSerialLine }: { onClose: () => void; onSerialLine?: (line: string) => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [midiLast, setMidiLast] = useState('');
  const [pads, setPads] = useState<Array<{ id: string; axes: number[]; buttons: boolean[] }>>([]);
  const [imu, setImu] = useState('not listening');
  const [geo, setGeo] = useState('not watching');
  const [battery, setBattery] = useState('not read');
  const [drops, setDrops] = useState<string[]>([]);
  const [pasted, setPasted] = useState('');
  const [wsLog, setWsLog] = useState<string[]>([]);
  const [wsUrl, setWsUrl] = useState('wss://echo.websocket.events');
  const [serialOut, setSerialOut] = useState('');
  const [serialIn, setSerialIn] = useState('');
  const [micLevel, setMicLevel] = useState('');
  const [recCount, setRecCount] = useState(0);
  const [camOn, setCamOn] = useState(false);
  const serialRef = useRef<Awaited<ReturnType<typeof openWebSerial>>>(null);
  const midiRef = useRef<Awaited<ReturnType<typeof openWebMidi>>>(null);
  const bleRef = useRef<Awaited<ReturnType<typeof openWebBluetooth>>>(null);
  const wsRef = useRef<ReturnType<typeof openWebSocketBridge> | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<Awaited<ReturnType<typeof openAudioInput>>>(null);
  const micTimerRef = useRef<number | null>(null);
  const oriOffRef = useRef<null | (() => void)>(null);
  const geoOffRef = useRef<null | (() => void)>(null);
  const dropElRef = useRef<HTMLDivElement>(null);
  const recRef = useRef(new InputRecorder());

  const setMsg = (k: string, v: string) => setStatus((s) => ({ ...s, [k]: v }));

  useEffect(() => () => { // release every open device when the panel closes
    try { serialRef.current?.close(); } catch { /* ignore */ }
    try { midiRef.current?.dispose(); } catch { /* ignore */ }
    try { bleRef.current?.disconnect(); } catch { /* ignore */ }
    try { wsRef.current?.close(); } catch { /* ignore */ }
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    try { audioRef.current?.dispose(); } catch { /* ignore */ }
    if (micTimerRef.current) clearInterval(micTimerRef.current);
    try { oriOffRef.current?.(); } catch { /* ignore */ }
    try { geoOffRef.current?.(); } catch { /* ignore */ }
  }, []);

  useEffect(() => { // drag-and-drop + clipboard bindings on the panel body
    const el = dropElRef.current;
    if (!el) return;
    const offDrop = bindFileDrop(el, (files) => setDrops(files.map((f) => f.name + ' (' + f.size + ' B)')));
    const offPaste = bindClipboardPaste((p) => setPasted((p.text || (p.image ? p.image.name : '')).slice(0, 80)));
    return () => { offDrop(); offPaste(); };
  }, []);

  const connectSerial = async () => {
    try {
      const h = await openWebSerial(9600);
      if (!h) { setMsg('serial', 'Web Serial not supported in this browser'); return; }
      serialRef.current = h;
      setMsg('serial', 'connected @ 9600 baud');
      const loop = async () => {
        while (serialRef.current) {
          const line = await serialRef.current.readLine();
          if (line == null) break;
          setSerialOut((prev) => (prev + '\n' + line).slice(-2000));
          if (onSerialLine) onSerialLine(line);
        }
      };
      loop().catch(() => setMsg('serial', 'connection closed'));
    } catch { setMsg('serial', 'connect failed or permission denied'); }
  };
  const sendSerial = async () => {
    if (!serialRef.current || !serialIn.trim()) return;
    try { await serialRef.current.write(serialIn + '\n'); setSerialIn(''); } catch { setMsg('serial', 'write failed'); }
  };
  const closeSerial = async () => {
    const h = serialRef.current;
    serialRef.current = null;
    try { await h?.close(); } catch { /* ignore */ }
    setMsg('serial', 'disconnected');
  };
  const connectMidi = async () => {
    try {
      const h = await openWebMidi((m) => setMidiLast('status ' + m.status.toString(16) + ' · ' + m.data1 + '/' + m.data2));
      if (!h) { setMsg('midi', 'Web MIDI not supported'); return; }
      midiRef.current = h;
      setMsg('midi', h.inputs.length + ' in · ' + h.outputs.length + ' out' + (h.inputs.length ? ' (' + h.inputs.join(', ') + ')' : ''));
    } catch { setMsg('midi', 'permission denied'); }
  };
  const connectBle = async () => {
    try {
      const h = await openWebBluetooth((line) => setMsg('ble', 'rx: ' + line.slice(0, 40)));
      if (!h) { setMsg('ble', 'Web Bluetooth not supported'); return; }
      bleRef.current = h;
      setMsg('ble', 'connected (Nordic UART)');
    } catch { setMsg('ble', 'cancelled or denied'); }
  };
  const connectWs = () => {
    try {
      wsRef.current?.close();
      wsRef.current = openWebSocketBridge(wsUrl, (data) => setWsLog((l) => [...l.slice(-9), data.slice(0, 80)]));
      setMsg('ws', 'connecting to ' + wsUrl + '…');
    } catch { setMsg('ws', 'bad URL'); }
  };
  const openCam = async () => {
    try {
      const stream = await openWebcam();
      if (!stream) { setMsg('cam', 'getUserMedia not supported'); return; }
      camStreamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => { /* autoplay */ }); }
      setCamOn(true);
      setMsg('cam', 'live');
    } catch { setMsg('cam', 'permission denied'); }
  };
  const closeCam = () => { camStreamRef.current?.getTracks().forEach((t) => t.stop()); camStreamRef.current = null; setCamOn(false); setMsg('cam', 'stopped'); };
  const openMic = async () => {
    try {
      const h = await openAudioInput();
      if (!h) { setMsg('mic', 'not supported'); return; }
      audioRef.current = h;
      micTimerRef.current = window.setInterval(() => {
        const spec = Array.from(h.getSpectrum());
        setMicLevel('RMS ' + h.getAmplitude().toFixed(3) + ' · peak bin ' + Math.max(0, ...spec).toFixed(0));
      }, 200);
      setMsg('mic', 'listening');
    } catch { setMsg('mic', 'permission denied'); }
  };
  const closeMic = () => { audioRef.current?.dispose(); audioRef.current = null; if (micTimerRef.current) { clearInterval(micTimerRef.current); micTimerRef.current = null; } setMicLevel(''); setMsg('mic', 'stopped'); };
  const pollPads = () => { const list = pollGamepads(); setPads(list); setMsg('gamepad', list.length ? list.map((p) => p.id).join(' · ') : 'none connected (press a button first)'); };
  const toggleOrientation = () => {
    if (oriOffRef.current) { oriOffRef.current(); oriOffRef.current = null; setImu('stopped'); return; }
    oriOffRef.current = listenDeviceOrientation((r) => setImu('α ' + (r.alpha ?? 0).toFixed(0) + '° · β ' + (r.beta ?? 0).toFixed(0) + '° · γ ' + (r.gamma ?? 0).toFixed(0) + '°'));
  };
  const toggleGeo = () => {
    if (geoOffRef.current) { geoOffRef.current(); geoOffRef.current = null; setGeo('stopped'); return; }
    geoOffRef.current = watchGeolocation((lat, lon, acc) => setGeo(lat.toFixed(4) + ', ' + lon.toFixed(4) + ' ±' + acc.toFixed(0) + ' m'));
    setGeo('waiting for permission…');
  };
  const readBattery = async () => { const b = await getBatteryInfo(); setBattery(b ? Math.round(b.level * 100) + '%' + (b.charging ? ' charging' : '') : 'Battery API not supported'); };
  const recStart = () => { recRef.current.start(); setRecCount(0); setMsg('rec', 'recording…'); };
  const recTap = () => { recRef.current.record('down', { x: Math.round(Math.random() * 100), y: Math.round(Math.random() * 60) }); setRecCount((n) => n + 1); };
  const recExport = () => { const ev = recRef.current.exportEvents(); setMsg('rec', ev.length + ' events · ' + JSON.stringify(ev.slice(0, 2))); };

  const row = (key: string, title: string, actions: ReactNode, extra?: ReactNode) => (
    <div className="hw-row">
      <div className="hw-main">
        <b>{title}</b>
        {status[key] && <span className="hw-status">{status[key]}</span>}
        {extra}
      </div>
      <div className="hw-actions">{actions}</div>
    </div>
  );

  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div ref={cardRef} tabIndex={-1} className="nf-card hw-card" role="dialog" aria-modal="true" aria-label="Hardware bridge" onClick={(e: any) => e.stopPropagation()}>
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title">Hardware Bridge</div>
            <div className="lib-view-sub">Connect real boards, sensors and controllers. Everything runs locally in your browser; unsupported APIs degrade gracefully.</div>
          </div>
          <button className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
        <div className="nf-body hw-body" ref={dropElRef}>
          {row('serial', 'Web Serial',
            <>
              <button type="button" className="btn btn-sm btn-primary" onClick={connectSerial}>Connect</button>
              <button type="button" className="btn btn-sm" onClick={closeSerial}>Close</button>
            </>,
            <>
              {serialOut && <span className="hw-log mono">{serialOut.slice(-240)}</span>}
              <span className="hw-inline">
                <input className="txt-in mono hw-in" value={serialIn} onChange={(e: any) => setSerialIn(e.target.value)} placeholder="Send to board…" aria-label="Serial send" onKeyDown={(e: any) => { if (e.key === 'Enter') sendSerial(); }} />
                <button type="button" className="btn btn-sm" onClick={sendSerial}>Send</button>
              </span>
            </>
          )}
          {row('midi', 'Web MIDI',
            <button type="button" className="btn btn-sm btn-primary" onClick={connectMidi}>Connect</button>,
            midiLast ? <span className="hw-log mono">{midiLast}</span> : null
          )}
          {row('ble', 'Web Bluetooth (NUS)',
            <button type="button" className="btn btn-sm btn-primary" onClick={connectBle}>Connect</button>
          )}
          {row('ws', 'WebSocket relay',
            <>
              <input className="txt-in mono hw-in" value={wsUrl} onChange={(e: any) => setWsUrl(e.target.value)} aria-label="WebSocket URL" />
              <button type="button" className="btn btn-sm btn-primary" onClick={connectWs}>Connect</button>
            </>,
            wsLog.length ? <span className="hw-log mono">{wsLog.join(' | ')}</span> : null
          )}
          {row('gamepad', 'Gamepad',
            <button type="button" className="btn btn-sm btn-primary" onClick={pollPads}>Poll</button>,
            pads.length ? <span className="hw-log mono">{pads.map((p) => p.id + ' axes ' + p.axes.map((a) => a.toFixed(2)).join(',')).join(' · ')}</span> : null
          )}
          {row('orient', 'Device orientation',
            <button type="button" className="btn btn-sm btn-primary" onClick={toggleOrientation}>{oriOffRef.current ? 'Stop' : 'Listen'}</button>,
            <span className="hw-log mono">{imu}</span>
          )}
          {row('geo', 'Geolocation',
            <button type="button" className="btn btn-sm btn-primary" onClick={toggleGeo}>{geoOffRef.current ? 'Stop' : 'Watch'}</button>,
            <span className="hw-log mono">{geo}</span>
          )}
          {row('battery', 'Battery',
            <button type="button" className="btn btn-sm btn-primary" onClick={readBattery}>Read</button>,
            <span className="hw-log mono">{battery}</span>
          )}
          {row('cam', 'Webcam',
            <>
              <button type="button" className="btn btn-sm btn-primary" onClick={openCam}>Open</button>
              <button type="button" className="btn btn-sm" onClick={closeCam}>Stop</button>
            </>,
            <video ref={videoRef} className="hw-video" style={{ display: camOn ? 'block' : 'none' }} muted playsInline />
          )}
          {row('mic', 'Microphone',
            <>
              <button type="button" className="btn btn-sm btn-primary" onClick={openMic}>Open</button>
              <button type="button" className="btn btn-sm" onClick={closeMic}>Stop</button>
            </>,
            micLevel ? <span className="hw-log mono">{micLevel}</span> : null
          )}
          {row('rec', 'Input recorder',
            <>
              <button type="button" className="btn btn-sm" onClick={recStart}>Start</button>
              <button type="button" className="btn btn-sm" onClick={recTap}>Record tap</button>
              <button type="button" className="btn btn-sm" onClick={recExport}>Export</button>
            </>,
            <span className="hw-log mono">{recCount} events</span>
          )}
          <div className="hw-row">
            <div className="hw-main">
              <b>Drag &amp; drop / paste</b>
              <span className="hw-status">Drop files anywhere on this panel, or paste text/images</span>
              {drops.length > 0 && <span className="hw-log mono">{drops.join(' · ')}</span>}
              {pasted && <span className="hw-log mono">pasted: {pasted}</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
