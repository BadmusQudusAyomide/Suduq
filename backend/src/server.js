import './env.js';
import app from './app.js';
import { isDatabaseConfigured } from './db/pool.js';
import { resumeSourceQueue } from './rag/queue.js';

const port = Number(process.env.PORT || 4000);

app.listen(port, () => {
  console.log(`Suduq API listening on http://localhost:${port}`);
  if (isDatabaseConfigured()) resumeSourceQueue().catch((error) => console.error('Source queue resume failed:', error.message));
});
