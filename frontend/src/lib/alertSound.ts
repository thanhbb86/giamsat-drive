/**
 * Bộ phát còi cảnh báo khẩn bằng Web Audio API (Zero external audio file, tự dọn dẹp tránh Memory Leak).
 */
const SOUND_PREF_KEY = 'driveguard_sound_enabled';

export function getSoundPreference(): boolean {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage quota errors
  }
}

class AlertSoundController {
  private ctx: AudioContext | null = null;
  private intervalId: number | null = null;
  private playing = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playSingleBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.36);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    } catch {
      // Autoplay blocked before first user gesture
    }
  }

  public startAlarm(): void {
    if (this.playing) return;
    if (!getSoundPreference()) return;
    this.playing = true;
    this.playSingleBeep();
    this.intervalId = window.setInterval(() => {
      if (!getSoundPreference()) {
        this.stopAlarm();
        return;
      }
      this.playSingleBeep();
    }, 2400);
  }

  public stopAlarm(): void {
    this.playing = false;
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public dispose(): void {
    this.stopAlarm();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}

export const alertSound = new AlertSoundController();
