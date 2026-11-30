const { scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const catalog = require('../notes-data/catalog.json');

const deriveKey = promisify(scrypt);
const salt = Buffer.from('add9372d11f0a20f5923b97388a3b6c0', 'hex');
const expected = Buffer.from('caf5ebd0838cb206a654976ccbbbd9e49f27f8327ddc9f98c3ae8f2ad5553a80', 'hex');

module.exports = async function notes(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const password = req.body?.password;
  if (typeof password !== 'string' || !password.length || password.length > 256) {
    return res.status(400).end();
  }

  const candidate = await deriveKey(password, salt, expected.length);
  if (!timingSafeEqual(candidate, expected)) return res.status(401).end();
  return res.status(200).json(catalog);
};
