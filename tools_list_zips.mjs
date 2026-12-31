import fs from 'fs';
import { execSync } from 'child_process';
const dir = 'assets/drive-download-20261231T093555Z-1-001';
for (const z of fs.readdirSync(dir).filter(f => f.endsWith('.zip'))) {
  console.log('==', z);
  try {
    // Use tar (bsdtar) which can read zip on Windows 10
    const out = execSync(`tar -tf "${dir}/${z}"`, { encoding: 'utf8' });
    console.log(out);
  } catch (e) { console.log('ERR', e.message); }
}
