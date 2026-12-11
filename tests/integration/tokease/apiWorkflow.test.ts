// @vitest-environment jsdom
import React from 'react';
import { renderHook, waitFor, cleanup } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useModeModeList from '@/renderer/hooks/agent/useModeModeList';
import { getPlatformByValue } from '@/renderer/utils/model/modelPlatforms';

const { fetchModels } = vi.hoisted(() => ({ fetchModels: vi.fn() }));
vi.mock('@/common', () => ({ mode: {}, ipcBridge: { mode: { fetchModelList: { invoke: fetchModels } } } }));

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(SWRConfig, { value: { provider: () => new Map(), errorRetryCount: 0 } }, children);

describe('Tokease model discovery through the existing backend bridge', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('waits for an API key before sending a request', async () => {
    const provider = getPlatformByValue('Tokease')!;
    const { result } = renderHook(() => useModeModeList(provider.platform, provider.base_url, ''), { wrapper });
    await waitFor(() => expect(result.current.data?.models).toEqual([]));
    expect(fetchModels).not.toHaveBeenCalled();
  });

  it('passes the Tokease key and endpoint to the backend and uses its dynamic catalog', async () => {
    fetchModels.mockResolvedValue({ models: ['code-best', { id: 'new-model', name: 'New server model' }] });
    const provider = getPlatformByValue('Tokease')!;
    const { result } = renderHook(() => useModeModeList(provider.platform, provider.base_url, 'test-only-key'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data?.models).toHaveLength(2));
    expect(fetchModels).toHaveBeenCalledWith(
      expect.objectContaining({ platform: 'custom', base_url: 'https://www.tokease.cn/v1', api_key: 'test-only-key' })
    );
    expect(result.current.data?.models[1]).toEqual({ label: 'New server model', value: 'new-model' });
  });

  it('surfaces authentication errors without supplying an invented fallback catalog', async () => {
    fetchModels.mockRejectedValue(new Error('401 invalid API key'));
    const { result } = renderHook(() => useModeModeList('custom', 'https://www.tokease.cn/v1', 'invalid-test-key'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.error?.message).toBe('401 invalid API key'));
    expect(result.current.data).toBeUndefined();
  });
});
