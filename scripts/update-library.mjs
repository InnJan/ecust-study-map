import { writeFile } from 'node:fs/promises';

const origin = 'https://lib.ecust.edu.cn/mirror-portal/ecust/realtime-occupancy-';
const request = async campus => {
  const response = await fetch(origin + campus, {
    signal: AbortSignal.timeout(12_000),
    headers: { 'accept': 'application/json' },
  });
  if (!response.ok) throw new Error(campus + ' HTTP ' + response.status);
  const payload = await response.json();
  const count = payload.data?.info;
  if (payload.code !== 1 || !Number.isSafeInteger(count) || count < 0) throw new Error('Invalid count for ' + campus);
  return count;
};

const [fengxian, xuhui] = await Promise.all([request('fengxian'), request('xuhui')]);
await writeFile(process.argv[2] || 'library-counts.json', JSON.stringify({
  fengxian, xuhui, fetchedAt: new Date().toISOString(),
}) + '\n');
