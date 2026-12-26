// npm run jobs            lists jobs (no personal data)
// npm run jobs -- retry KEY   puts a dead job back where it failed
import { join } from 'node:path';
import { JobStore } from './store/jobs.ts';

const store = new JobStore(join(process.env.DATA_DIR || 'data', 'jobs.sqlite'));
const [command, key] = process.argv.slice(2);
if (command === 'retry' && key) {
  console.log(store.retryDead(key, Date.now()) ? `Queued again: ${key}` : `Cannot retry: ${key} is not a dead job, or its personal data has been deleted`);
} else {
  console.table(store.all().map((j) => ({ key: j.key, state: j.state, print_job: j.print_job_id, reason: j.reason })));
}
store.close();
