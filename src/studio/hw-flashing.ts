/* Firmware flashing safety: image validation, erase/write/verify phases,
   bootloader reset timeouts and overwrite warnings (strict TS, zero deps). */

export interface FlashBoardTarget {
  id: string;
  name: string;
  mcu: string;
  flashBytes: number;
  pageSize: number;
  /** Bytes reserved for the bootloader at the top of flash. */
  bootloaderReserveBytes: number;
  bootloader: 'avrdude' | 'esptool' | 'uf2' | 'stlink';
  /** AVR-style 3-byte device signature, when the target declares one. */
  signature: [number, number, number] | null;
}

const FLASH_TARGETS: Record<'uno' | 'nano' | 'esp32' | 'rp2040' | 'stm32', FlashBoardTarget> = {
  uno: { id: 'uno', name: 'Arduino Uno R3', mcu: 'ATmega328P', flashBytes: 32_256, pageSize: 128, bootloaderReserveBytes: 512, bootloader: 'avrdude', signature: [0x1e, 0x95, 0x0f] },
  nano: { id: 'nano', name: 'Arduino Nano', mcu: 'ATmega328P', flashBytes: 30_720, pageSize: 128, bootloaderReserveBytes: 2_048, bootloader: 'avrdude', signature: [0x1e, 0x95, 0x0f] },
  esp32: { id: 'esp32', name: 'ESP32 DevKit', mcu: 'ESP32', flashBytes: 4_194_304, pageSize: 4096, bootloaderReserveBytes: 32_768, bootloader: 'esptool', signature: null },
  rp2040: { id: 'rp2040', name: 'Raspberry Pi Pico', mcu: 'RP2040', flashBytes: 2_097_152, pageSize: 4096, bootloaderReserveBytes: 0, bootloader: 'uf2', signature: null },
  stm32: { id: 'stm32', name: 'STM32 Blue Pill', mcu: 'STM32F103C8', flashBytes: 65_536, pageSize: 1024, bootloaderReserveBytes: 0, bootloader: 'stlink', signature: null }
};

export const FLASH_BOARD_TARGETS: Readonly<Record<string, FlashBoardTarget>> = Object.freeze(FLASH_TARGETS);

/** Standard CRC-32 (IEEE 802.3) over firmware bytes. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] ?? 0;
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface FirmwareImage {
  /** Board the binary was built for; checked against the connected target. */
  boardId?: string;
  bytes: Uint8Array;
  /** Optional precomputed CRC-32 of the binary. */
  checksumCrc32?: number;
  /** Optional device signature read from the binary metadata. */
  signature?: [number, number, number] | null;
  label?: string;
}

export interface FirmwareValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  size: number;
  maxSize: number;
  checksum: number;
  targetId: string;
}

/** Validate target board ID, binary checksum and flash-size bounds before any write (0617). */
export function validateFirmwareImage(image: FirmwareImage, targetId: string): FirmwareValidation {
  const target = FLASH_BOARD_TARGETS[String(targetId || '').trim()] ?? FLASH_TARGETS.uno;
  const bytes = image && image.bytes instanceof Uint8Array ? image.bytes : new Uint8Array(0);
  const maxSize = Math.max(0, target.flashBytes - target.bootloaderReserveBytes);
  const errors: string[] = [];
  const warnings: string[] = [];
  const checksum = crc32(bytes);
  if (bytes.length === 0) errors.push('Firmware image is empty.');
  if (bytes.length > maxSize) errors.push(`Firmware is ${bytes.length} bytes but ${target.name} fits at most ${maxSize} bytes (${target.flashBytes} flash - ${target.bootloaderReserveBytes} bootloader).`);
  if (image?.boardId && image.boardId !== target.id) errors.push(`Firmware was built for "${image.boardId}" but the connected board is "${target.id}".`);
  if (image?.checksumCrc32 !== undefined && (image.checksumCrc32 >>> 0) !== checksum) errors.push(`Checksum mismatch: expected 0x${(image.checksumCrc32 >>> 0).toString(16)}, computed 0x${checksum.toString(16)}.`);
  if (image?.signature && target.signature) {
    const same = image.signature.every((v, i) => v === target.signature?.[i]);
    if (!same) errors.push(`Device signature ${image.signature.map((b) => b.toString(16)).join(':')} does not match ${target.id} (${target.signature.map((b) => b.toString(16)).join(':')}).`);
  }
  if (bytes.length % target.pageSize !== 0) warnings.push(`Image is not a multiple of the ${target.pageSize}-byte page size; the last page will be padded with 0xFF.`);
  if (!image?.boardId) warnings.push('Firmware does not declare a board ID; target was assumed from the connection.');
  return { ok: errors.length === 0, errors, warnings, size: bytes.length, maxSize, checksum, targetId: target.id };
}

export type FlashPhase = 'validating' | 'erasing' | 'writing' | 'verifying' | 'done' | 'aborted' | 'failed';

export interface FlashDevice {
  erase(offset: number, length: number): Promise<void> | void;
  write(offset: number, bytes: Uint8Array): Promise<void> | void;
  read(offset: number, length: number): Promise<Uint8Array> | Uint8Array;
}

export interface FlashPhaseRecord {
  phase: FlashPhase;
  ok: boolean;
  bytes: number;
  message?: string;
}

export interface FlashSessionResult {
  ok: boolean;
  status: 'done' | 'aborted' | 'failed';
  error?: string;
  phases: FlashPhaseRecord[];
  verified: boolean;
  bytesWritten: number;
}

export interface FlashSessionOptions {
  chunkSize?: number;
  verifyEachChunk?: boolean;
  onProgress?: (progress: { phase: FlashPhase; offset: number; total: number; percent: number }) => void;
}

/** Explicit safety guidance when a flash is aborted mid-way (0618). */
export function abortSafetyWarning(phase: FlashPhase): string {
  if (phase === 'erasing') return 'Flash is being erased - do not unplug power or USB until the operation finishes or the board may be left blank.';
  if (phase === 'writing') return 'Firmware write was interrupted - the board may not boot. Keep it connected and re-flash before removing power.';
  if (phase === 'verifying') return 'Verification was interrupted - the write completed but was not confirmed. Re-flash to be safe.';
  return 'No flash operation is active; it is safe to disconnect.';
}

/**
 * Erase → write → verify flashing session with abort support. Aborting stops
 * between chunks only, and always reports the safety warning for the phase.
 */
export class FirmwareFlashSession {
  private abortRequested = false;
  private abortReason = '';
  private currentPhase: FlashPhase = 'validating';
  private readonly device: FlashDevice;
  private readonly target: FlashBoardTarget;
  private readonly chunkSize: number;
  private readonly verifyEachChunk: boolean;
  private readonly onProgress: FlashSessionOptions['onProgress'];

  constructor(device: FlashDevice, targetId: string, opts: FlashSessionOptions = {}) {
    this.device = device;
    this.target = FLASH_BOARD_TARGETS[String(targetId || '').trim()] ?? FLASH_TARGETS.uno;
    this.chunkSize = Number.isFinite(opts.chunkSize) && (opts.chunkSize as number) > 0 ? Math.floor(opts.chunkSize as number) : this.target.pageSize;
    this.verifyEachChunk = opts.verifyEachChunk !== false;
    this.onProgress = opts.onProgress;
  }

  /** Request an abort; takes effect between chunks. */
  abort(reason = 'user requested abort'): string {
    this.abortRequested = true;
    this.abortReason = reason;
    return abortSafetyWarning(this.currentPhase);
  }

  get aborted(): boolean { return this.abortRequested; }
  get phase(): FlashPhase { return this.currentPhase; }

  async flash(image: FirmwareImage): Promise<FlashSessionResult> {
    const phases: FlashPhaseRecord[] = [];
    const validation = validateFirmwareImage(image, this.target.id);
    if (!validation.ok) {
      phases.push({ phase: 'validating', ok: false, bytes: validation.size, message: validation.errors.join(' ') });
      this.currentPhase = 'failed';
      return { ok: false, status: 'failed', error: validation.errors.join(' '), phases, verified: false, bytesWritten: 0 };
    }
    phases.push({ phase: 'validating', ok: true, bytes: validation.size });

    const padded = new Uint8Array(Math.ceil(image.bytes.length / this.chunkSize) * this.chunkSize).fill(0xff);
    padded.set(image.bytes.slice(0, validation.size));

    this.currentPhase = 'erasing';
    try {
      await this.device.erase(0, padded.length);
      phases.push({ phase: 'erasing', ok: true, bytes: padded.length });
    } catch (error) {
      phases.push({ phase: 'erasing', ok: false, bytes: 0, message: String(error) });
      this.currentPhase = 'failed';
      return { ok: false, status: 'failed', error: `Erase failed: ${error instanceof Error ? error.message : String(error)}`, phases, verified: false, bytesWritten: 0 };
    }

    let written = 0;
    this.currentPhase = 'writing';
    for (let offset = 0; offset < padded.length; offset += this.chunkSize) {
      if (this.abortRequested) {
        phases.push({ phase: 'aborted', ok: false, bytes: written, message: abortSafetyWarning(this.currentPhase) });
        const phasesBefore = this.currentPhase;
        this.currentPhase = 'aborted';
        return { ok: false, status: 'aborted', error: `${this.abortReason} (${phasesBefore})`, phases, verified: false, bytesWritten: written };
      }
      const chunk = padded.subarray(offset, offset + this.chunkSize);
      try {
        await this.device.write(offset, chunk);
      } catch (error) {
        phases.push({ phase: 'writing', ok: false, bytes: written, message: String(error) });
        this.currentPhase = 'failed';
        return { ok: false, status: 'failed', error: `Write failed at ${offset}: ${error instanceof Error ? error.message : String(error)}`, phases, verified: false, bytesWritten: written };
      }
      written += chunk.length;
      this.onProgress?.({ phase: 'writing', offset: written, total: padded.length, percent: Math.round((written / padded.length) * 1000) / 10 });
    }
    phases.push({ phase: 'writing', ok: true, bytes: written });

    this.currentPhase = 'verifying';
    let verified = true;
    for (let offset = 0; offset < padded.length; offset += this.chunkSize) {
      if (this.abortRequested) {
        phases.push({ phase: 'aborted', ok: false, bytes: offset, message: abortSafetyWarning('verifying') });
        this.currentPhase = 'aborted';
        return { ok: false, status: 'aborted', error: `${this.abortReason} (verifying)`, phases, verified: false, bytesWritten: written };
      }
      const expected = padded.subarray(offset, offset + this.chunkSize);
      if (!this.verifyEachChunk) continue;
      let actual: Uint8Array;
      try {
        actual = await this.device.read(offset, expected.length);
      } catch (error) {
        phases.push({ phase: 'verifying', ok: false, bytes: offset, message: String(error) });
        this.currentPhase = 'failed';
        return { ok: false, status: 'failed', error: `Verify read failed at ${offset}: ${error instanceof Error ? error.message : String(error)}`, phases, verified: false, bytesWritten: written };
      }
      for (let i = 0; i < expected.length; i++) {
        if ((actual[i] ?? 0xff) !== expected[i]) {
          verified = false;
          phases.push({ phase: 'verifying', ok: false, bytes: offset, message: `Mismatch at ${offset + i}: wrote 0x${(expected[i] ?? 0).toString(16)}, read 0x${(actual[i] ?? 0xff).toString(16)}.` });
          break;
        }
      }
      if (!verified) {
        this.currentPhase = 'failed';
        return { ok: false, status: 'failed', error: 'Verification failed: flash contents do not match the image.', phases, verified: false, bytesWritten: written };
      }
    }
    phases.push({ phase: 'verifying', ok: true, bytes: padded.length });
    phases.push({ phase: 'done', ok: true, bytes: written });
    this.currentPhase = 'done';
    return { ok: true, status: 'done', phases, verified: true, bytesWritten: written };
  }
}

/* ---------------------------------------------------------------------------
 * Bootloader reset sequences: 1200-bps touch and DTR/RTS pulse (0642).
 * ------------------------------------------------------------------------- */

export interface BootloaderResetOptions {
  touchBaudRate?: number;
  pulseMs?: number;
  settleMs?: number;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface ResetPlanStep {
  atMs: number;
  action: 'open-1200' | 'close-1200' | 'dtr-low' | 'rts-low' | 'dtr-high' | 'rts-high' | 'wait-bootloader';
  note: string;
}

/** Deterministic reset pulse plan with explicit timing for the hardware layer. */
export function planBootloaderReset(opts: BootloaderResetOptions = {}, boardId = 'uno'): ResetPlanStep[] {
  const touch = opts.touchBaudRate === undefined ? 1200 : Math.max(1, Math.floor(opts.touchBaudRate));
  const pulse = Number.isFinite(opts.pulseMs) && (opts.pulseMs as number) > 0 ? Math.floor(opts.pulseMs as number) : 100;
  const settle = Number.isFinite(opts.settleMs) && (opts.settleMs as number) >= 0 ? Math.floor(opts.settleMs as number) : 250;
  const target = FLASH_BOARD_TARGETS[boardId] ?? FLASH_TARGETS.uno;
  const steps: ResetPlanStep[] = [];
  if (target.bootloader === 'avrdude') {
    steps.push({ atMs: 0, action: 'open-1200', note: `Open the port at ${touch} baud (1200-bps touch resets the AVR).` });
    steps.push({ atMs: pulse, action: 'close-1200', note: 'Close immediately; the bootloader runs for ~2 s.' });
  }
  steps.push({ atMs: pulse, action: 'dtr-low', note: 'Assert DTR to hold the ESP/STM32 in reset.' });
  steps.push({ atMs: pulse, action: 'rts-low', note: 'Assert RTS to select the bootloader strap.' });
  steps.push({ atMs: pulse + pulse, action: 'dtr-high', note: 'Release DTR.' });
  steps.push({ atMs: pulse * 2, action: 'rts-high', note: 'Release RTS; the bootloader starts.' });
  steps.push({ atMs: pulse * 2 + settle, action: 'wait-bootloader', note: 'Wait for the bootloader port to enumerate.' });
  return steps;
}

export type BootloaderResetStatus = 'idle' | 'waiting' | 'ready' | 'timed-out' | 'failed' | 'aborted';

export interface BootloaderPollResult {
  status: BootloaderResetStatus;
  attempts: number;
  waitedMs: number;
  remainingMs: number;
  retryAvailable: boolean;
  message: string;
}

/** Reset handshake tracker with explicit timeout and retry limit - never waits forever. */
export class BootloaderResetSequence {
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private startedAtMs: number | null = null;
  private attempts = 0;
  private status: BootloaderResetStatus = 'idle';
  private aborted = false;

  constructor(opts: BootloaderResetOptions = {}) {
    this.timeoutMs = Number.isFinite(opts.timeoutMs) && (opts.timeoutMs as number) > 0 ? Math.floor(opts.timeoutMs as number) : 2_000;
    this.maxRetries = Number.isFinite(opts.maxRetries) && (opts.maxRetries as number) >= 0 ? Math.floor(opts.maxRetries as number) : 3;
  }

  start(nowMs = 0): void {
    this.startedAtMs = nowMs;
    this.attempts = 1;
    this.status = 'waiting';
    this.aborted = false;
  }

  /** Poll the bootloader; pass `bootloaderSeen` when the port enumerated. */
  poll(input: { nowMs: number; bootloaderSeen?: boolean }): BootloaderPollResult {
    const now = Number.isFinite(input.nowMs) ? input.nowMs : 0;
    if (this.startedAtMs === null) {
      return { status: 'idle', attempts: 0, waitedMs: 0, remainingMs: this.timeoutMs, retryAvailable: true, message: 'Reset sequence not started.' };
    }
    const waitedMs = Math.max(0, now - this.startedAtMs);
    if (this.aborted) {
      return { status: 'aborted', attempts: this.attempts, waitedMs, remainingMs: Math.max(0, this.timeoutMs - waitedMs), retryAvailable: false, message: 'Reset aborted by user.' };
    }
    if (input.bootloaderSeen) {
      this.status = 'ready';
      return { status: 'ready', attempts: this.attempts, waitedMs, remainingMs: Math.max(0, this.timeoutMs - waitedMs), retryAvailable: false, message: 'Bootloader port detected.' };
    }
    if (waitedMs >= this.timeoutMs) {
      const retryAvailable = this.attempts <= this.maxRetries;
      this.status = retryAvailable ? 'timed-out' : 'failed';
      return {
        status: this.status,
        attempts: this.attempts,
        waitedMs,
        remainingMs: 0,
        retryAvailable,
        message: retryAvailable
          ? `Bootloader did not appear within ${this.timeoutMs} ms (attempt ${this.attempts}/${this.maxRetries + 1}); retry available.`
          : `Bootloader did not appear after ${this.attempts} attempts; check the USB cable and driver.`
      };
    }
    this.status = 'waiting';
    return { status: 'waiting', attempts: this.attempts, waitedMs, remainingMs: this.timeoutMs - waitedMs, retryAvailable: true, message: 'Waiting for the bootloader port…' };
  }

  /** Retry after a timeout (bounded by maxRetries). */
  retry(nowMs = 0): boolean {
    if (this.status !== 'timed-out' || this.attempts > this.maxRetries) return false;
    this.attempts++;
    this.startedAtMs = nowMs;
    this.status = 'waiting';
    return true;
  }

  abort(): void {
    this.aborted = true;
    this.status = 'aborted';
  }

  get currentStatus(): BootloaderResetStatus { return this.status; }
  get attemptCount(): number { return this.attempts; }
}

/* ---------------------------------------------------------------------------
 * Overwrite warning for a board whose signature differs from the project (0646).
 * ------------------------------------------------------------------------- */

export interface OverwriteDecision {
  needsConfirmation: boolean;
  severity: 'none' | 'warning' | 'danger';
  message: string | null;
}

/** Decide whether to warn before overwriting existing firmware on a physical board. */
export function evaluateFirmwareOverwrite(input: {
  hasExistingFirmware: boolean;
  existingSignature?: string | null;
  targetSignature: string | null;
  boardName?: string;
}): OverwriteDecision {
  if (!input.hasExistingFirmware) return { needsConfirmation: false, severity: 'none', message: null };
  const target = input.targetSignature ? String(input.targetSignature) : null;
  const existing = input.existingSignature ? String(input.existingSignature) : null;
  const board = input.boardName ? ` on ${input.boardName}` : '';
  if (target && existing && target.toLowerCase() === existing.toLowerCase()) {
    return {
      needsConfirmation: true,
      severity: 'warning',
      message: `This will overwrite the existing firmware${board} with the same board signature (${target}). Confirm before continuing.`
    };
  }
  return {
    needsConfirmation: true,
    severity: 'danger',
    message: `The connected board${board} has a different signature (${existing ?? 'unknown'}) than the project target (${target ?? 'unknown'}). Flashing may brick it - confirm only if you know the board.`
  };
}
