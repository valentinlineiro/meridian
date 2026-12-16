const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

// hash both sides to equal length, then compare without early exit
export const tokenMatches = async (given: string, expected: string): Promise<boolean> => {
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
};

export const bearerOf = (req: Request): string | null => /^Bearer (.+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1] ?? null;

// fail closed: a missing secret never matches anything
export const hasBearer = async (req: Request, secret: string | undefined): Promise<boolean> => {
  const given = bearerOf(req);
  return !!secret && !!given && (await tokenMatches(given, secret));
};
