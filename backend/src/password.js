const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const deriveKey = promisify(scrypt);

function validPassword(password) {
  return typeof password === 'string' && [...password].length >= 8 &&
    Buffer.byteLength(password) <= 1024 && /[a-z]/i.test(password) && /[0-9]/.test(password);
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function matchesPassword(password, hash) {
  const [salt, expected] = hash.split(':');
  return timingSafeEqual(await deriveKey(password, salt, 64), Buffer.from(expected, 'hex'));
}

module.exports = { validPassword, hashPassword, matchesPassword };
