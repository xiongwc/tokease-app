/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { CdnGenericProvider } from './cdnGenericProvider';
import type { CdnGenericProviderConfiguration } from './cdnGenericProvider';
import type { GenericServerOptions } from 'builder-util-runtime';

export const CDN_UPDATE_BASE_URL = 'https://www.tokease.cn/releases';

export type CdnFeedOptions = CdnGenericProviderConfiguration & {
  updateProvider: typeof CdnGenericProvider;
};

/** Resolve only an explicitly configured fork repository, never upstream. */
export function getTokeaseReleaseRepo(): string | null {
  const repo = process.env.TOKEASE_RELEASE_REPO?.trim();
  return repo && /^[\w.-]+\/[\w.-]+$/.test(repo) && repo.toLowerCase() !== 'iofficeai/aionui' ? repo : null;
}

/** GitHub release assets share one directory, unlike the legacy versioned CDN. */
export function getTokeaseReleaseBaseUrl(): string {
  const repo = getTokeaseReleaseRepo();
  return repo ? `https://github.com/${repo}/releases/latest/download` : CDN_UPDATE_BASE_URL;
}

export function buildCdnFeedOptions(): CdnFeedOptions | GenericServerOptions {
  if (getTokeaseReleaseRepo()) {
    return { provider: 'generic', url: getTokeaseReleaseBaseUrl() };
  }
  return {
    provider: 'custom',
    url: CDN_UPDATE_BASE_URL,
    updateProvider: CdnGenericProvider,
  };
}
