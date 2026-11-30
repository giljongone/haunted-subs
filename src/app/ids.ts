// 22-char base36 ids from crypto.getRandomValues (works in insecure contexts such as file://).
export function newId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += (b % 36).toString(36);
  return (out + Date.now().toString(36)).slice(0, 22);
}
