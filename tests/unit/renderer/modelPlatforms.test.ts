/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 *
 * Locks the MODEL_PLATFORMS presentation order: the array order is what the
 * add-platform picker renders, so partner placement is part of the contract.
 */

import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PLATFORM_VALUE,
  MODEL_PLATFORMS,
  getPlatformByValue,
  isCustomOption,
} from '@renderer/utils/model/modelPlatforms';

describe('MODEL_PLATFORMS ordering', () => {
  it('puts Tokease first while keeping the other providers available', () => {
    const values = MODEL_PLATFORMS.map((p) => p.value);
    expect(values.slice(0, 3)).toEqual(['Tokease', 'Tokease-Global', 'custom']);
    expect(values).toContain('Moonshot');
    expect(values).toContain('Moonshot-Global');
  });

  it('defaults the add-model modal platform to the first list entry', () => {
    expect(DEFAULT_PLATFORM_VALUE).toBe(MODEL_PLATFORMS[0].value);
    expect(DEFAULT_PLATFORM_VALUE).toBe('Tokease');
  });

  it('defines each Moonshot entry exactly once', () => {
    const moonshotEntries = MODEL_PLATFORMS.filter((p) => p.value.startsWith('Moonshot'));
    expect(moonshotEntries.map((p) => p.value)).toEqual(['Moonshot', 'Moonshot-Global']);
    expect(moonshotEntries.map((p) => p.base_url)).toEqual([
      'https://api.moonshot.cn/v1',
      'https://api.moonshot.ai/v1',
    ]);
  });
});

describe('Tokease provider compatibility', () => {
  it.each(['Tokease', 'Tokease-Global'])('uses the existing OpenAI-compatible backend for %s', (value) => {
    const provider = getPlatformByValue(value);
    expect(provider?.platform).toBe('custom');
    expect(new URL('models', `${provider?.base_url}/`).pathname).toBe('/v1/models');
    expect(isCustomOption(value)).toBe(false);
  });

  it('does not fall back to a Tokease endpoint for an unknown provider', () => {
    expect(getPlatformByValue('unknown-provider')).toBeUndefined();
  });
});
