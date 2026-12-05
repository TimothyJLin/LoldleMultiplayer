import { useCallback, useRef, useState } from 'react';

function playTone(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.08,
  delay = 0
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function useSound() {
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('wm_muted') === '1';
    } catch {
      return false;
    }
  });
  const ctxRef = useRef<AudioContext | null>(null);

  const getCtx = useCallback((): AudioContext | null => {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctxRef.current) {
      ctxRef.current = new AudioCtx();
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, [muted]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('wm_muted', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const playLockIn = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    playTone(ctx, 440, 0.11, 'triangle', 0.09, 0);
    playTone(ctx, 659.25, 0.18, 'triangle', 0.09, 0.07);
  }, [getCtx]);

  const playReroll = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    playTone(ctx, 523.25, 0.07, 'sine', 0.07, 0);
    playTone(ctx, 392, 0.07, 'sine', 0.07, 0.05);
    playTone(ctx, 587.33, 0.12, 'triangle', 0.08, 0.1);
  }, [getCtx]);

  const playTurnStart = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    playTone(ctx, 587.33, 0.1, 'sine', 0.08, 0);
    playTone(ctx, 880, 0.18, 'sine', 0.08, 0.09);
  }, [getCtx]);

  const playGameWin = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    playTone(ctx, 523.25, 0.12, 'triangle', 0.08, 0);
    playTone(ctx, 659.25, 0.12, 'triangle', 0.08, 0.08);
    playTone(ctx, 783.99, 0.22, 'triangle', 0.09, 0.16);
  }, [getCtx]);

  const playSilverScrapes = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    const notes = [440, 523.25, 659.25, 587.33, 659.25, 880];
    notes.forEach((n, idx) => {
      playTone(ctx, n, 0.12, 'sawtooth', 0.045, idx * 0.085);
    });
  }, [getCtx]);

  const playVictory = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    playTone(ctx, 523.25, 0.16, 'triangle', 0.09, 0);
    playTone(ctx, 659.25, 0.16, 'triangle', 0.09, 0.12);
    playTone(ctx, 783.99, 0.16, 'triangle', 0.09, 0.24);
    playTone(ctx, 1046.5, 0.45, 'triangle', 0.11, 0.36);
  }, [getCtx]);

  const playEmote = useCallback(() => {
    const ctx = getCtx();
    if (!ctx) return;
    playTone(ctx, 740, 0.08, 'sine', 0.05, 0);
  }, [getCtx]);

  return {
    muted,
    toggleMute,
    playLockIn,
    playReroll,
    playTurnStart,
    playGameWin,
    playSilverScrapes,
    playVictory,
    playEmote,
  };
}
