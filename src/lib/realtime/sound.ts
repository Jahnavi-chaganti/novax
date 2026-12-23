"use client";

/**
 * Web Audio API synthesized SOC alert tones.
 * Produces distinct audio cues for HIGH vs CRITICAL security alerts with zero external audio files.
 */
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, startOffset: number, duration: number, type: OscillatorType, volume: number) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playAlertSound(severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL") {
  try {
    if (severity === "CRITICAL") {
      // Urgent dual-tone descending pulse
      playTone(880, 0, 0.14, "sawtooth", 0.08);
      playTone(620, 0.16, 0.14, "sawtooth", 0.08);
      playTone(880, 0.34, 0.18, "sawtooth", 0.09);
    } else if (severity === "HIGH") {
      // Distinct crisp double chime
      playTone(660, 0, 0.12, "triangle", 0.07);
      playTone(520, 0.15, 0.16, "triangle", 0.06);
    }
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}
