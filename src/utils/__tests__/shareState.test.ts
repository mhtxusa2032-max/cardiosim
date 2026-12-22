import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMETERS, PARAMETER_DEFS } from '@/engine/parameters';
import { scenarioParameters } from '@/data/scenarios';
import {
  buildShareUrl,
  decodeShareState,
  encodeShareState,
  readShareStateFromSearch,
  SHARE_STATE_PARAM,
} from '@/utils/shareState';

describe('shareable state links', () => {
  it('round-trips the baseline configuration through a short URL-safe token', () => {
    const encoded = encodeShareState({
      params: DEFAULT_PARAMETERS,
      fidelity: 'coupled',
      scenarioId: 'baseline',
    });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(encoded.length).toBeLessThan(80);

    const decoded = decodeShareState(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.fidelity).toBe('coupled');
    expect(decoded?.scenarioId).toBe('baseline');
    expect(decoded?.params).toEqual(DEFAULT_PARAMETERS);
  });

  it('keeps a scenario and its adjusted inputs exact', () => {
    const params = {
      ...scenarioParameters('exercise'),
      heartRate: 132,
      baroreflexEnabled: false,
      hemoglobin: 11.5,
    };
    const decoded = decodeShareState(
      encodeShareState({ params, fidelity: 'lumped', scenarioId: 'exercise' }),
    );
    expect(decoded).toEqual({
      params,
      fidelity: 'lumped',
      scenarioId: 'exercise',
    });
  });

  it('restores a custom configuration from resting defaults', () => {
    const params = { ...DEFAULT_PARAMETERS, bloodVolume: 4600, valveRegurgitation: 0.4 };
    const decoded = decodeShareState(
      encodeShareState({ params, fidelity: 'coupled', scenarioId: 'custom' }),
    );
    expect(decoded?.scenarioId).toBe('custom');
    expect(decoded?.params.bloodVolume).toBe(4600);
    expect(decoded?.params.valveRegurgitation).toBe(0.4);

    const unknown = decodeShareState(
      encodeShareState({ params, fidelity: 'coupled', scenarioId: 'removed-scenario' }),
    );
    expect(unknown?.scenarioId).toBe('custom');
    expect(unknown?.params.bloodVolume).toBe(4600);
  });

  it('clamps out-of-range values and ignores unknown fields', () => {
    const decoded = decodeShareState(
      encodeShareState({
        params: { ...DEFAULT_PARAMETERS, heartRate: 9999, systemicResistance: -4 },
        fidelity: 'coupled',
        scenarioId: 'baseline',
      }),
    );
    expect(decoded?.params.heartRate).toBe(PARAMETER_DEFS.heartRate.max);
    expect(decoded?.params.systemicResistance).toBe(PARAMETER_DEFS.systemicResistance.min);
  });

  it('rejects malformed, unsupported, and oversized tokens', () => {
    expect(decodeShareState('')).toBeNull();
    expect(decodeShareState('not valid base64!')).toBeNull();
    expect(decodeShareState('abc')).toBeNull();
    const wrongVersion = btoa(JSON.stringify({ v: 2, f: 'coupled', s: 'baseline' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeShareState(wrongVersion)).toBeNull();
    const wrongFidelity = btoa(JSON.stringify({ v: 1, f: 'magic', s: 'baseline' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeShareState(wrongFidelity)).toBeNull();
    expect(decodeShareState('A'.repeat(5000))).toBeNull();
  });

  it('builds a link and reads the state back while keeping other query options', () => {
    const url = buildShareUrl(
      {
        params: { ...DEFAULT_PARAMETERS, bloodVolume: 4500 },
        fidelity: 'coupled',
        scenarioId: 'hemorrhage',
      },
      'https://example.com',
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://example.com');
    expect(parsed.pathname).toBe('/');
    const token = parsed.searchParams.get(SHARE_STATE_PARAM);
    expect(token).toBeTruthy();
    expect(decodeShareState(token ?? '')?.params.bloodVolume).toBe(4500);

    const fromSearch = readShareStateFromSearch(`?eq=cardiac-output&${SHARE_STATE_PARAM}=${token}`);
    expect(fromSearch.found).toBe(true);
    expect(fromSearch.remainingSearch).toBe('?eq=cardiac-output');
    expect(fromSearch.config?.scenarioId).toBe('hemorrhage');

    expect(readShareStateFromSearch('?eq=cardiac-output')).toEqual({
      found: false,
      config: null,
      remainingSearch: '?eq=cardiac-output',
    });

    const invalid = readShareStateFromSearch(`?${SHARE_STATE_PARAM}=broken`);
    expect(invalid.found).toBe(true);
    expect(invalid.config).toBeNull();
    expect(invalid.remainingSearch).toBe('');
  });
});
