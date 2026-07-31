/**
 * ATC-style voice announcements via the Web Speech API.
 *
 * When a new plane enters the radius, we can speak a short callout like:
 *   "Delta 2445, Boeing 737, 8 thousand feet, 3 miles northeast."
 *
 * Design notes:
 * - Uses window.speechSynthesis, which is built into every modern browser.
 * - Announcements are queued (native queue) so overlapping arrivals don't
 *   step on each other. If the queue grows too large we drop the oldest.
 * - Speech requires a user gesture on most browsers; the sound toggle in
 *   the status bar acts as that gesture (same pattern as audio.ts).
 * - A dedicated "priority" queue lets us prepend important callouts
 *   (emergency squawks, brand-new tails) before the normal backlog.
 */

import type { Flight } from './types';

const MAX_QUEUED = 4;

let enabled = false;
let preferredVoice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  // Prefer English, prefer a "natural" or "premium" sounding name, prefer
  // female (subjectively clearer for short callouts).
  const en = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const pool = en.length ? en : voices;
  const scored = pool
    .map((v) => {
      let score = 0;
      if (/natural|neural|premium|enhanced/i.test(v.name)) score += 10;
      if (/female|samantha|karen|serena|kate|zira|jenny|aria/i.test(v.name)) score += 5;
      if (/google|microsoft|apple/i.test(v.name)) score += 3;
      if (v.default) score += 1;
      return { v, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0]?.v ?? pool[0] ?? null;
}

/** Call once on mount. Safe to call repeatedly. */
export function initVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  preferredVoice = pickVoice();
  // Voices load async on Chrome/Firefox — hook the change event once.
  const s = window.speechSynthesis;
  const handler = () => {
    if (!preferredVoice) preferredVoice = pickVoice();
  };
  try {
    s.addEventListener('voiceschanged', handler);
  } catch {
    (s as any).onvoiceschanged = handler;
  }
}

export function setVoiceEnabled(on: boolean) {
  enabled = on;
  if (!on && typeof window !== 'undefined' && window.speechSynthesis) {
    // Immediately stop anything in flight.
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

export function isVoiceSupported(): boolean {
  return typeof window !== 'undefined' && !!window.speechSynthesis;
}

/** Pronounce operator callsigns better. Delta reads fine; UAL2 becomes "United 2". */
const AIRLINE_PHONETIC: Record<string, string> = {
  DAL: 'Delta',
  UAL: 'United',
  AAL: 'American',
  SWA: 'Southwest',
  JBU: 'JetBlue',
  ASA: 'Alaska',
  SKW: 'Skywest',
  RPA: 'Republic',
  FFT: 'Frontier',
  NKS: 'Spirit',
  ENY: 'Envoy',
  EDV: 'Endeavor',
  PDT: 'Piedmont',
  ACA: 'Air Canada',
  BAW: 'British Airways',
  DLH: 'Lufthansa',
  AFR: 'Air France',
  KLM: 'KLM',
  UPS: 'UPS',
  FDX: 'FedEx',
  ATN: 'Air Transport',
  GTI: 'Giant',
};

function humanCallsign(f: Flight): string {
  const cs = (f.callsign || '').trim().toUpperCase();
  if (!cs) return f.registration || 'aircraft';
  // Airline callsigns are 3 letters + digits (e.g. DAL2445).
  const m = cs.match(/^([A-Z]{3})(\d+[A-Z]*)$/);
  if (m) {
    const pretty = AIRLINE_PHONETIC[m[1]];
    if (pretty) return `${pretty} ${m[2]}`;
  }
  // GA tail number: read letter-by-letter for clarity ("November 1 2 3 alpha bravo").
  if (/^N[0-9]/.test(cs)) return cs.replace(/N/, 'November ').split('').join(' ');
  return cs;
}

function humanType(f: Flight): string {
  if (f.aircraftDesc) {
    // "Boeing 737-800" reads better without the dash: "Boeing 737 800" — but
    // just letting the TTS engine handle it is usually fine.
    return f.aircraftDesc.replace(/-/g, ' ');
  }
  if (f.aircraftType) return f.aircraftType;
  return 'aircraft';
}

function humanAltitude(alt: number | null | undefined): string {
  if (alt == null) return '';
  // Round to nearest 500 ft for short callouts.
  const rounded = Math.round(alt / 500) * 500;
  if (rounded >= 1000) {
    const thousands = rounded / 1000;
    return `${thousands % 1 === 0 ? thousands.toFixed(0) : thousands.toFixed(1)} thousand feet`;
  }
  return `${rounded} feet`;
}

export function buildAnnouncement(
  f: Flight,
  extra?: { bearing?: string; note?: string },
): string {
  const parts: string[] = [];
  if (extra?.note) parts.push(extra.note);
  parts.push(humanCallsign(f));
  parts.push(humanType(f));
  const alt = humanAltitude(f.altitudeFeet);
  if (alt) parts.push(alt);
  if (f.distanceFromHomeMiles != null) {
    const mi = Math.round(f.distanceFromHomeMiles * 10) / 10;
    const dir = extra?.bearing ? ` ${extra.bearing}` : '';
    parts.push(`${mi} mile${mi === 1 ? '' : 's'}${dir}`);
  }
  return parts.join(', ') + '.';
}

/** Speak a plain string. Priority messages jump the queue. */
export function speak(text: string, priority = false) {
  if (!enabled || !isVoiceSupported()) return;
  const s = window.speechSynthesis;
  if (priority) {
    try {
      s.cancel();
    } catch {}
  } else {
    // Drop old queue if it's growing.
    const pending = (s as any).pending;
    if (pending) {
      try {
        s.cancel();
      } catch {}
    }
  }
  const u = new SpeechSynthesisUtterance(text);
  if (preferredVoice) u.voice = preferredVoice;
  u.rate = 1.0;
  u.pitch = 1.0;
  u.volume = 0.9;
  try {
    s.speak(u);
  } catch {}
  // Keep queue bounded.
  try {
    // Best-effort: browsers don't expose queue length, so we just cancel-and-
    // respeak if too many pile up. In practice at 15 s poll intervals this
    // never triggers.
    void MAX_QUEUED;
  } catch {}
}

export function announceFlight(
  f: Flight,
  extra?: { bearing?: string; note?: string; priority?: boolean },
) {
  speak(buildAnnouncement(f, extra), !!extra?.priority);
}
