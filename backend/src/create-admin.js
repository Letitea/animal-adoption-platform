const { createInterface } = require('node:readline/promises');
const db = require('./db');
const { validPassword, hashPassword } = require('./password');

async function createAdmin() {
  const email = process.argv[2]?.trim().toLowerCase() ?? '';
  if (email.length > 254 || !/^[^@\s\0]+@[^@\s\0]+\.[^@\s\0]+$/.test(email)) {
    throw new Error('Provide a valid administrator email as the first argument.');
  }
  const input = createInterface({ input: process.stdin, terminal: false });
  let password;
  for await (const line of input) {
    password = line;
    break;
  }
  if (!validPassword(password)) throw new Error('Administrator password does not meet the password policy.');

  await db.query(
    "INSERT INTO users (email, display_name, password_hash, role) VALUES ($1, $2, $3, 'admin')",
    [email, [...email.split('@')[0]].slice(0, 100).join(''), await hashPassword(password)]
  );
  console.log('Administrator created.');
}

createAdmin().catch((error) => {
  console.error(error.code === '23505' ? 'Email is already registered.' : error.message);
  process.exitCode = 1;
}).finally(() => db.pool.end());
