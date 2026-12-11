import { writeFileSync } from 'node:fs';
import { hashPass, PBKDF2_LEGACY, MAXPW } from '../public/_worker.js';

const password = process.env.ADMIN_PASSWORD || '';

if (password.length < 12 || password.length > MAXPW) {
  console.log('Password harus 12-1024 karakter.');
  process.exit(1);
}

const hash = await hashPass(password, {
  iterations: PBKDF2_LEGACY
});

writeFileSync(
  'admin-update.sql',
  `UPDATE users SET pass='${hash}' WHERE username='admin' AND role='admin';`
);

console.log('SQL UPDATE berhasil dibuat.');
