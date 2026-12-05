import { spawnSync } from 'node:child_process';

const result = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', shell: process.platform === 'win32' });
let report;
try { report = JSON.parse(result.stdout); } catch {
  console.error(result.stderr || 'Não foi possível ler o relatório do npm audit.');
  process.exit(1);
}
const allowed = new Set(['GHSA-mrhx-c7xc-m3w5']);
const vulnerabilities = Object.entries(report.vulnerabilities ?? {});
const unexpected = vulnerabilities.filter(([, entry]) =>
  !(entry.via ?? []).some((via) => typeof via === 'object' && allowed.has(via.url?.split('/').pop()))
  || (entry.via ?? []).some((via) => typeof via === 'object' && !allowed.has(via.url?.split('/').pop()))
);
const known = vulnerabilities.filter(([, entry]) =>
  (entry.via ?? []).some((via) => typeof via === 'object' && allowed.has(via.url?.split('/').pop()))
);
console.log(`npm audit: ${vulnerabilities.length} dependência(s) afetada(s); ${known.length} correspondem ao alerta Zod permitido.`);
if (unexpected.length || result.status > 1) {
  console.error('Foram encontrados alertas novos ou não permitidos:', unexpected.map(([name]) => name).join(', '));
  process.exit(1);
}
