export function isPublicIPv4(address: string) {
  const octets = address.split(".");
  if (
    octets.length !== 4 ||
    octets.some((part) => !/^(0|[1-9][0-9]{0,2})$/.test(part))
  )
    return false;
  const parts = octets.map(Number);
  if (parts.some((part) => part > 255)) return false;
  const [a, b] = parts;
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0)) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0)
  );
}
