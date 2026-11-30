import { useCallback, useEffect, useState } from 'react';
import {
  generateBuildBrief,
  type AIChoice,
  type AutomaticFallbackEvent,
  type BuildBrief,
} from './ai';
import type { PrivacyLabel, RoutingTrace } from './privacy';

const HISTORY_KEY = 'xfree-studio.inference-history.v1';
const MAX_HISTORY = 30;
const MAX_PROMPT_CHARS = 3000;
const MAX_RESPONSE_CHARS = 12000;

export type InferenceHistoryEntry = {
  id: string;
  prompt: string;
  response: string;
  mode: AIChoice;
  source: 'on_device' | 'in_cloud';
  latencyMs: number;
  completedAt: string;
  trace: RoutingTrace;
  automaticFallback?: AutomaticFallbackEvent;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isTrace(value: unknown): value is RoutingTrace {
  return isRecord(value)
    && typeof value.label === 'string'
    && typeof value.cloudAllowed === 'boolean'
    && (value.complexity === 'DIRECT' || value.complexity === 'MULTI_STEP')
    && typeof value.mode === 'string';
}

function readHistory(): InferenceHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is InferenceHistoryEntry =>
      isRecord(entry)
      && typeof entry.id === 'string'
      && typeof entry.prompt === 'string'
      && typeof entry.response === 'string'
      && (entry.mode === 'Hybrid' || entry.mode === 'On-device' || entry.mode === 'Cloud')
      && (entry.source === 'on_device' || entry.source === 'in_cloud')
      && typeof entry.latencyMs === 'number'
      && Number.isFinite(entry.latencyMs)
      && typeof entry.completedAt === 'string'
      && isTrace(entry.trace)
      && (!entry.automaticFallback || (
        isRecord(entry.automaticFallback)
        && entry.automaticFallback.label === 'Automatic Fallback'
        && typeof entry.automaticFallback.reason === 'string'
        && entry.automaticFallback.source === 'in_cloud'
      ))
    ).slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

/**
 * Stores successful build briefs only in this browser's localStorage.
 * Nothing in this history service writes to Firebase or synchronizes devices.
 */
export function useInferenceEngine() {
  const [history, setHistory] = useState<InferenceHistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setHistory(readHistory());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
    } catch {
      // History is a convenience; inference should still work if storage is full or blocked.
    }
  }, [history, loaded]);

  const runInference = useCallback(async (
    prompt: string,
    mode: AIChoice,
    cloudConsent: boolean,
    onProgress?: (progress: number) => void,
    onFallback?: (event: AutomaticFallbackEvent) => void,
  ): Promise<BuildBrief> => {
    const label: PrivacyLabel = cloudConsent ? 'PUBLIC' : 'LOCAL_ONLY';
    const result = await generateBuildBrief(prompt, mode, onProgress, label, onFallback);
    const entry: InferenceHistoryEntry = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      prompt: prompt.trim().slice(0, MAX_PROMPT_CHARS),
      response: result.text.slice(0, MAX_RESPONSE_CHARS),
      mode,
      source: result.source,
      latencyMs: result.trace.latencyMs ?? 0,
      completedAt: new Date().toISOString(),
      trace: result.trace,
      automaticFallback: result.automaticFallback,
    };
    setHistory(current => [entry, ...current.filter(item => item.id !== entry.id)].slice(0, MAX_HISTORY));
    return result;
  }, []);

  const clearHistory = useCallback(() => setHistory([]), []);

  return { history, runInference, clearHistory };
}
