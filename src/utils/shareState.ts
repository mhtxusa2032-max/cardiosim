import type { CardiovascularParameters, ModelFidelity } from '@/engine/types';
import { DEFAULT_PARAMETERS, PARAMETER_KEYS, normalizeParameters } from '@/engine/parameters';
import { getScenario, SCENARIOS, scenarioParameters } from '@/data/scenarios';
import type { EngineConfigSnapshot } from '@/types/notebook';

export const SHARE_STATE_PARAM = 'state';
const MAX_SHARE_STATE_LENGTH = 4096;
const SHARE_PAYLOAD_VERSION = 1;

type Dict = Record<string, unknown>;

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(encoded: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) throw new Error('Invalid share link encoding.');
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function resolveShareScenarioId(scenarioId: unknown): string {
  if (scenarioId === 'custom') return 'custom';
  if (typeof scenarioId === 'string' && SCENARIOS.some((scenario) => scenario.id === scenarioId)) {
    return scenarioId;
  }
  return 'custom';
}

export function shareScenarioName(scenarioId: unknown): string {
  const resolved = resolveShareScenarioId(scenarioId);
  return resolved === 'custom' ? 'Custom configuration' : getScenario(resolved).name;
}

function baseParameters(scenarioId: string): CardiovascularParameters {
  if (scenarioId === 'custom') return { ...DEFAULT_PARAMETERS };
  return scenarioParameters(scenarioId);
}

/**
 * Encode the current scenario, fidelity, and adjusted inputs as a short
 * URL-safe token. Inputs that match the scenario defaults are left out.
 */
export function encodeShareState(config: EngineConfigSnapshot): string {
  const scenarioId = resolveShareScenarioId(config.scenarioId);
  const fidelity: ModelFidelity = config.fidelity === 'lumped' ? 'lumped' : 'coupled';
  const params = normalizeParameters(config.params);
  const base = baseParameters(scenarioId);
  const adjusted: Record<string, number | boolean> = {};
  for (const key of PARAMETER_KEYS) {
    if (params[key] !== base[key]) adjusted[key] = params[key];
  }
  const payload = JSON.stringify({
    v: SHARE_PAYLOAD_VERSION,
    s: scenarioId,
    f: fidelity,
    p: adjusted,
  });
  return bytesToBase64Url(new TextEncoder().encode(payload));
}

/**
 * Decode a share token. Invalid, unsupported, or oversized tokens return null.
 */
export function decodeShareState(encoded: string): EngineConfigSnapshot | null {
  if (
    typeof encoded !== 'string' ||
    encoded.length === 0 ||
    encoded.length > MAX_SHARE_STATE_LENGTH
  ) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded)));
    if (!isRecord(parsed) || parsed.v !== SHARE_PAYLOAD_VERSION) return null;
    if (parsed.f !== 'coupled' && parsed.f !== 'lumped') return null;
    const fidelity: ModelFidelity = parsed.f;
    const scenarioId = resolveShareScenarioId(parsed.s);
    const params = baseParameters(scenarioId);
    const adjusted = isRecord(parsed.p) ? parsed.p : {};
    for (const key of PARAMETER_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(adjusted, key)) continue;
      const value = adjusted[key];
      if (key === 'baroreflexEnabled') {
        if (typeof value === 'boolean') params.baroreflexEnabled = value;
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        (params[key] as number) = value;
      }
    }
    return { params: normalizeParameters(params), fidelity, scenarioId };
  } catch {
    return null;
  }
}

export function buildShareUrl(config: EngineConfigSnapshot, origin?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const url = new URL('/', base || 'http://localhost');
  url.searchParams.set(SHARE_STATE_PARAM, encodeShareState(config));
  return url.toString();
}

export function readShareStateFromSearch(search: string): {
  found: boolean;
  config: EngineConfigSnapshot | null;
  remainingSearch: string;
} {
  const params = new URLSearchParams(search);
  if (!params.has(SHARE_STATE_PARAM)) {
    return { found: false, config: null, remainingSearch: search };
  }
  const encoded = params.get(SHARE_STATE_PARAM) ?? '';
  params.delete(SHARE_STATE_PARAM);
  const rest = params.toString();
  return {
    found: true,
    config: decodeShareState(encoded),
    remainingSearch: rest ? `?${rest}` : '',
  };
}
