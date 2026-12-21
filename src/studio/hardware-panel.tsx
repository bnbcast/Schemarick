/* Hardware Bridge panel: streamlined real microcontroller connections
   (Web Serial USB, Web Bluetooth BLE UART, WebSocket Relay). */
import { reportCaughtError } from './error-reporting.ts';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useDialogA11y } from './dialog-a11y.ts';
import { sharedBodyScrollLock } from './a11y-dialog.ts';
import {
  openWebSerial,
  openWebBluetooth,
  openWebSocketBridge,
  describeSerialSettings,
  SubscriptionRegistry
} from './hardware-bridge.ts';

/** Hold the shared body scroll lock while a modal is open (0792). */
function useModalScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const lock = sharedBodyScrollLock();
    if (!lock) return;
    return lock.lock();
  }, [active]);
}

export function HardwareBridgePanel({
  onClose,
  onSerialLine
}: {
  onClose: () => void;
  onSerialLine?: (line: string) => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  useModalScrollLock(true);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [baud, setBaud] = useState(9600);
  const [serialConnected, setSerialConnected] = useState(false);
  const [bleConnected, setBleConnected] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsLog, setWsLog] = useState<string[]>([]);
  const [wsUrl, setWsUrl] = useState('ws://localhost:8765');
  const [serialOut, setSerialOut] = useState('');
  const [serialIn, setSerialIn] = useState('');
  const [bleLog, setBleLog] = useState('');

  const serialRef = useRef<Awaited<ReturnType<typeof openWebSerial>>>(null);
  const subsRef = useRef<SubscriptionRegistry | null>(null);
  const bleRef = useRef<Awaited<ReturnType<typeof openWebBluetooth>>>(null);
  const wsRef = useRef<ReturnType<typeof openWebSocketBridge> | null>(null);

  const setMsg = (k: string, v: string) => setStatus((s) => ({ ...s, [k]: v }));
  const subscriptions = (): SubscriptionRegistry => (subsRef.current ??= new SubscriptionRegistry());

  useEffect(() => () => {
    subsRef.current?.releaseAll();
    subsRef.current = null;
    try { serialRef.current?.close(); } catch (caught) { reportCaughtError('studio-hardware-panel', caught); /* ignore */ }
    try { bleRef.current?.disconnect(); } catch (caught) { reportCaughtError('studio-hardware-panel', caught); /* ignore */ }
    try { wsRef.current?.close(); } catch (caught) { reportCaughtError('studio-hardware-panel', caught); /* ignore */ }
  }, []);

  const connectSerial = async () => {
    try {
      const h = await openWebSerial(baud);
      if (!h) {
        setMsg('serial', 'Web Serial requires Chrome or Edge over HTTPS/localhost');
        return;
      }
      serialRef.current = h;
      setSerialConnected(true);
      setMsg('serial', `Connected · ${describeSerialSettings(h.settings)}`);
      subscriptions().set('serial-unplug', h.onUnplug(() => {
        subsRef.current?.delete('serial-unplug');
        serialRef.current = null;
        setSerialConnected(false);
        setMsg('serial', 'USB unplugged - port and stream locks released');
      }));
      const loop = async () => {
        while (serialRef.current) {
          const line = await serialRef.current.readLine();
          if (line == null) break;
          setSerialOut((prev) => (prev ? prev + '\n' + line : line).slice(-2000));
          if (onSerialLine) onSerialLine(line);
        }
      };
      loop().catch(() => {
        setSerialConnected(false);
        setMsg('serial', 'Connection closed');
      });
    } catch (error) {
      setSerialConnected(false);
      setMsg('serial', error instanceof Error ? error.message : 'Connection cancelled or permission denied');
    }
  };

  const sendSerial = async () => {
    if (!serialRef.current || !serialIn.trim()) return;
    try {
      await serialRef.current.write(serialIn + '\n');
      setSerialIn('');
    } catch {
      setMsg('serial', 'Write failed');
    }
  };

  const closeSerial = async () => {
    subsRef.current?.delete('serial-unplug');
    const h = serialRef.current;
    serialRef.current = null;
    try { await h?.close(); } catch (caught) { reportCaughtError('studio-hardware-panel', caught); /* ignore */ }
    setSerialConnected(false);
    setMsg('serial', 'Disconnected');
  };

  const connectBle = async () => {
    try {
      const h = await openWebBluetooth((line) => {
        setBleLog((prev) => (prev ? prev + '\n' + line : line).slice(-1200));
        if (onSerialLine) onSerialLine('[BLE] ' + line);
      });
      if (!h) {
        setMsg('ble', 'Web Bluetooth not supported in this browser');
        return;
      }
      bleRef.current = h;
      setBleConnected(true);
      setMsg('ble', 'Connected (Nordic UART)');
    } catch {
      setBleConnected(false);
      setMsg('ble', 'Cancelled or permission denied');
    }
  };

  const closeBle = () => {
    try { bleRef.current?.disconnect(); } catch (caught) { reportCaughtError('studio-hardware-panel', caught); /* ignore */ }
    bleRef.current = null;
    setBleConnected(false);
    setMsg('ble', 'Disconnected');
  };

  const connectWs = () => {
    try {
      wsRef.current?.close();
      wsRef.current = openWebSocketBridge(wsUrl, (data) => {
        setWsLog((l) => [...l.slice(-7), data.slice(0, 100)]);
        if (onSerialLine) onSerialLine('[WS] ' + data);
      });
      setWsConnected(true);
      setMsg('ws', `Connecting to ${wsUrl}…`);
    } catch {
      setWsConnected(false);
      setMsg('ws', 'Invalid WebSocket URL');
    }
  };

  const closeWs = () => {
    try { wsRef.current?.close(); } catch (caught) { reportCaughtError('studio-hardware-panel', caught); /* ignore */ }
    wsRef.current = null;
    setWsConnected(false);
    setMsg('ws', 'Disconnected');
  };

  const renderCard = (
    key: string,
    title: string,
    description: string,
    connected: boolean,
    actions: ReactNode,
    extra?: ReactNode
  ) => (
    <div
      key={key}
      data-testid={`hw-card-${key}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '14px 16px',
        border: '1px solid var(--stroke)',
        borderRadius: 10,
        background: 'var(--surface-1)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 13.5, fontWeight: 600 }}>{title}</strong>
            <span
              style={{
                fontSize: 11.5,
                color: connected ? '#16a34a' : 'var(--text-3, #6b7280)',
                fontWeight: connected ? 600 : 400
              }}
            >
              · {status[key] || (connected ? 'Connected' : 'Ready')}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3, #6b7280)', marginTop: 2 }}>{description}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>{actions}</div>
      </div>
      {extra}
    </div>
  );

  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div
        ref={cardRef}
        tabIndex={-1}
        data-testid="hardware-bridge-modal"
        className="nf-card"
        style={{ maxWidth: 640, width: '92vw' }}
        role="dialog"
        aria-modal="true"
        aria-label="Hardware Bridge"
        onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
      >
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title">Hardware Bridge</div>
            <div className="lib-view-sub">Connect physical microcontroller boards over USB Serial, Bluetooth UART, or a local WebSocket relay.</div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="nf-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '14px 16px 18px' }}>
          {renderCard(
            'serial',
            'Web Serial (USB)',
            'Stream serial telemetry directly to and from Arduino, ESP32, STM32, or RP2040 boards.',
            serialConnected,
            <>
              <select
                aria-label="Serial baud rate"
                value={baud}
                onChange={(e: { target: { value: string } }) => setBaud(Number(e.target.value))}
                style={{
                  height: 28,
                  padding: '0 8px',
                  borderRadius: 6,
                  border: '1px solid var(--stroke)',
                  background: 'var(--surface-2)',
                  color: 'var(--text-1)',
                  fontSize: 12
                }}
              >
                <option value={9600}>9600 baud</option>
                <option value={57600}>57600 baud</option>
                <option value={115200}>115200 baud</option>
                <option value={230400}>230400 baud</option>
                <option value={921600}>921600 baud</option>
                <option value={2000000}>2000000 baud</option>
              </select>
              {!serialConnected ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={connectSerial}>Connect</button>
              ) : (
                <button type="button" className="btn btn-sm" onClick={closeSerial}>Disconnect</button>
              )}
            </>,
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="txt-in mono"
                  style={{ flex: 1, height: 30, fontSize: 12 }}
                  value={serialIn}
                  onChange={(e: { target: { value: string } }) => setSerialIn(e.target.value)}
                  placeholder="Send command to board…"
                  aria-label="Serial send"
                  onKeyDown={(e: { key: string }) => { if (e.key === 'Enter') sendSerial(); }}
                />
                <button type="button" className="btn btn-sm" disabled={!serialConnected} onClick={sendSerial}>Send</button>
              </div>
              {serialOut && (
                <pre className="hw-log mono" style={{ margin: 0, maxHeight: 88, overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                  {serialOut.slice(-400)}
                </pre>
              )}
            </>
          )}

          {renderCard(
            'ble',
            'Web Bluetooth (BLE UART)',
            'Connect wireless microcontrollers exposing the Nordic UART Service (NUS).',
            bleConnected,
            !bleConnected ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={connectBle}>Connect</button>
            ) : (
              <button type="button" className="btn btn-sm" onClick={closeBle}>Disconnect</button>
            ),
            bleLog ? (
              <pre className="hw-log mono" style={{ margin: 0, maxHeight: 72, overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                {bleLog.slice(-300)}
              </pre>
            ) : null
          )}

          {renderCard(
            'ws',
            'WebSocket Relay',
            'Bridge hardware data through a local serial-to-WebSocket proxy or remote telemetry endpoint.',
            wsConnected,
            !wsConnected ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={connectWs}>Connect</button>
            ) : (
              <button type="button" className="btn btn-sm" onClick={closeWs}>Disconnect</button>
            ),
            <>
              <input
                className="txt-in mono"
                style={{ width: '100%', height: 30, fontSize: 12 }}
                value={wsUrl}
                onChange={(e: { target: { value: string } }) => setWsUrl(e.target.value)}
                aria-label="WebSocket URL"
                placeholder="ws://localhost:8765"
              />
              {wsLog.length > 0 && (
                <div className="hw-log mono" style={{ maxHeight: 72, overflowY: 'auto' }}>
                  {wsLog.join(' | ')}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
