/**
 * Snapshot public Zap counts to data/zap-counts.json so the home page can
 * server-render "Most zapped" close to the live order.
 */
import { writeFile } from 'fs/promises';
import { parseZapCounts } from '../src/lib/zap-counts';

const response = await fetch('https://ai.dosa.dev/api/v1/count');
if (!response.ok) throw new Error(`Zap counts request failed: ${response.status}`);
const counts = parseZapCounts(await response.json());
if (Object.keys(counts).length === 0) throw new Error('Zap counts response is empty');
await writeFile('data/zap-counts.json', `${JSON.stringify(counts, null, 2)}\n`);
console.log(`Saved zap counts for ${Object.keys(counts).length} tools`);
