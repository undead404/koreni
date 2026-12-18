import { mentionsIndex, mentionsSettings, tableSettings, tablesIndex } from './config.mjs';
import { completeTask } from './meili.mjs';

export async function initializeIndexes(request) {
  for (const [uid, settings] of [[mentionsIndex, mentionsSettings], [tablesIndex, tableSettings]]) {
    try {
      await request('/indexes/' + uid);
    } catch (error) {
      if (error.status !== 404) throw error;
      await completeTask(request, '/indexes', { method: 'POST', body: { uid, primaryKey: 'id' } });
    }
    await completeTask(request, '/indexes/' + uid + '/settings', { method: 'PATCH', body: settings });
  }
}
