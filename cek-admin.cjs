const fs = require('fs');
const crypto = require('crypto');
const sql = fs.readFileSync('admin.sql', 'utf8');
const m = sql.match(/VALUES\('admin','Admin TU','([^']+)','admin'\)/);
if (!m) throw Error('SQL TIDAK TERBACA');
const [, n, salt, expected] = m[1].split('$');
const actual = crypto.pbkdf2Sync(
  process.env.ADMIN_PASSWORD || '',
  Buffer.from(salt, 'hex'),
  Number(n), 32, 'sha256'
).toString('hex');
console.log(actual === expected ? 'PASSWORD COCOK' : 'PASSWORD TIDAK COCOK');
