import { setTimeout as delay } from 'node:timers/promises';

export function createMeiliClient(origin, key) {
  return async function request(path, { method = 'GET', body, contentType = 'application/json', timeout = 15_000 } = {}) {
    const headers = key ? { Authorization: 'Bearer ' + key } : {};
    if (body !== undefined) headers['Content-Type'] = contentType;
    const response = await globalThis.fetch(origin + path, {
      method,
      headers,
      body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
      signal: globalThis.AbortSignal.timeout(timeout),
    });
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.message || 'Meilisearch returned HTTP ' + response.status);
      error.status = response.status;
      error.code = result.code;
      throw error;
    }
    return result;
  };
}

export async function waitForTask(request, taskUid) {
  while (true) {
    const task = await request('/tasks/' + taskUid);
    if (task.status === 'succeeded') return task;
    if (task.status === 'failed' || task.status === 'canceled') {
      throw new Error('Meilisearch task ' + taskUid + ': ' + (task.error?.message || task.status));
    }
    await delay(300);
  }
}

export async function completeTask(request, path, options) {
  const task = await request(path, options);
  return waitForTask(request, task.taskUid);
}
