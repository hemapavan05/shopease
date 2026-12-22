export function parseCredentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  // bcrypt only reads the first 72 bytes.
  if (password.length < 8 || Buffer.byteLength(password) > 72) return null;
  return { email, password };
}
