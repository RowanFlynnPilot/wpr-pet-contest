// The newsroom's clock: every time an email prints and the day a free vote
// counts toward are read in this zone. NEWSROOM_TIME_ZONE on the functions
// (setup.mjs sets it from the newsroom entry) must match the database's
// newsroom_time_zone() (0043) and the site's newsrooms.js: setup.mjs sets
// all three from the one entry. Unset, or not a zone this runtime knows, it is Central:
// WPR's, and what every contest before 0043 ran on.

export const DEFAULT_TIME_ZONE = "America/Chicago";

export function validZone(zone: string | null | undefined): string | null {
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}

function fromEnv(): string | null {
  try {
    // Not optionalEnv: templates.ts is also read by Node scripts (the deck).
    const deno = (globalThis as { Deno?: { env?: { get(name: string): string | undefined } } }).Deno;
    return deno?.env?.get("NEWSROOM_TIME_ZONE")?.trim() || null;
  } catch {
    return null;
  }
}

const asked = fromEnv();
export const TIME_ZONE = validZone(asked) ?? DEFAULT_TIME_ZONE;
if (asked && TIME_ZONE !== asked) console.error(`NEWSROOM_TIME_ZONE is not a time zone: ${asked}. Using ${DEFAULT_TIME_ZONE}.`);
