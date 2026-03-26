import { getURLAndInit } from '~/misc/request-helper';
import { ClashAPIConfig } from '~/types';

export async function fetchRuleProviderContent(
  name: string,
  apiConfig: ClashAPIConfig
): Promise<string[]> {
  const { url, init } = getURLAndInit(apiConfig);
  const res = await fetch(
    url + `/providers/rules/${encodeURIComponent(name)}/content`,
    init
  );
  if (!res.ok) throw new Error(`Failed to fetch: ${res.statusText}`);
  const data = await res.json();
  return data.content || [];
}

export async function updateRuleProviderContent(
  name: string,
  content: string[],
  apiConfig: ClashAPIConfig
): Promise<void> {
  const { url, init } = getURLAndInit(apiConfig);
  const res = await fetch(
    url + `/providers/rules/${encodeURIComponent(name)}/content`,
    {
      ...init,
      method: 'PUT',
      body: JSON.stringify({ content }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Failed to save');
  }
}
