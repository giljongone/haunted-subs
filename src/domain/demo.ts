// POL-11 demo spirits: fictional services only, no real brands.
import { addDays, DAY_IN_MS, parseLocalDate } from './dates';
import type { Ctx, Currency, Cycle, PriceChange, Subscription } from './types';

interface DemoSeed {
  name: string;
  usdMinor: number;
  cycle: Cycle;
  daysUntilBill: number;
  createdDaysAgo: number;
  lastUsedDaysAgo: number | null;
  /** Times marked used; defaults to a small number when omitted. */
  useCount?: number;
  cancelPath: string;
  cancelNote: string;
  /** Older prices, oldest first: the price was `fromUsdMinor` until `daysAgo` days ago. */
  pastPrices?: { fromUsdMinor: number; daysAgo: number }[];
  buriedDaysAgo?: number;
}

/** The six spirits behind the empty-ledger `Summon demo spirits` button (E2E expects exactly these). */
export const DEMO_SEEDS: DemoSeed[] = [
  { name: 'Moonlit Streams', usdMinor: 1399, cycle: 'monthly', daysUntilBill: 12, createdDaysAgo: 210, lastUsedDaysAgo: 2, cancelPath: 'moonlit/cancel', cancelNote: 'Account → Plan → End membership' },
  { name: 'Catacomb Cloud', usdMinor: 299, cycle: 'monthly', daysUntilBill: 2, createdDaysAgo: 400, lastUsedDaysAgo: 1, cancelPath: 'catacomb/billing', cancelNote: 'Storage settings → Downgrade to free' },
  { name: 'Phantom Fitness', usdMinor: 2499, cycle: 'monthly', daysUntilBill: 19, createdDaysAgo: 120, lastUsedDaysAgo: 47, cancelPath: 'phantom/stop', cancelNote: 'Front desk only — call before the 1st' },
  { name: 'Hexbeat Music', usdMinor: 1199, cycle: 'monthly', daysUntilBill: 8, createdDaysAgo: 300, lastUsedDaysAgo: 3, cancelPath: 'hexbeat/account', cancelNote: 'Profile → Subscription → Cancel', pastPrices: [{ fromUsdMinor: 999, daysAgo: 9 }] },
  { name: 'Gravewords Reader', usdMinor: 5999, cycle: 'yearly', daysUntilBill: 143, createdDaysAgo: 222, lastUsedDaysAgo: 11, cancelPath: 'gravewords/plan', cancelNote: 'Turn off auto-renew in Library settings' },
  { name: 'Banshee Bulletin', usdMinor: 650, cycle: 'monthly', daysUntilBill: 25, createdDaysAgo: 90, lastUsedDaysAgo: 6, cancelPath: 'banshee/unsubscribe', cancelNote: 'Email the night editor to stop delivery' },
];

/** Usage counts for the core six when they arrive as part of the full ledger. */
const CORE_USE_COUNTS: Record<string, number> = {
  'Moonlit Streams': 86, 'Catacomb Cloud': 150, 'Phantom Fitness': 7, 'Hexbeat Music': 260, 'Gravewords Reader': 44, 'Banshee Bulletin': 31,
};

/**
 * Extra spirits for the auto-filled first visit. Chosen to hit every state the UI can show:
 * all filter windows (today … 351 days), neglect just over/under 30 days, never used, brand new,
 * one/two-step price rises, an old rise, a price drop, tiny to heavy amounts, long names, and graves of
 * different ages.
 */
export const EXTRA_SEEDS: DemoSeed[] = [
  { name: 'Wraithwire Internet', usdMinor: 4999, cycle: 'monthly', daysUntilBill: 0, createdDaysAgo: 520, lastUsedDaysAgo: 0, useCount: 312, cancelPath: 'wraithwire/end', cancelNote: 'Call support and ask for the retention desk' },
  { name: 'Ghoul Grocer Box', usdMinor: 6900, cycle: 'monthly', daysUntilBill: 1, createdDaysAgo: 150, lastUsedDaysAgo: 64, useCount: 9, cancelPath: 'ghoul/skip', cancelNote: 'Pause deliveries, then cancel from the app' },
  { name: 'Specter Studio Pro', usdMinor: 23999, cycle: 'yearly', daysUntilBill: 40, createdDaysAgo: 700, lastUsedDaysAgo: 20, useCount: 140, cancelPath: 'specter/plan', cancelNote: 'Admin console → Billing → Cancel renewal', pastPrices: [{ fromUsdMinor: 17999, daysAgo: 380 }, { fromUsdMinor: 19999, daysAgo: 15 }] },
  { name: 'Cryptkeeper VPN', usdMinor: 899, cycle: 'monthly', daysUntilBill: 4, createdDaysAgo: 75, lastUsedDaysAgo: null, useCount: 0, cancelPath: 'cryptkeeper/account', cancelNote: 'Account page → Subscription → Turn off renewal' },
  { name: 'Lantern Learning', usdMinor: 1999, cycle: 'monthly', daysUntilBill: 11, createdDaysAgo: 240, lastUsedDaysAgo: 33, useCount: 12, cancelPath: 'lantern/billing', cancelNote: 'Settings → Membership → Cancel' },
  { name: 'Coven Chat Plus', usdMinor: 499, cycle: 'monthly', daysUntilBill: 16, createdDaysAgo: 60, lastUsedDaysAgo: 1, useCount: 205, cancelPath: 'coven/plus', cancelNote: 'In-app: Profile → Plus → Manage' },
  { name: 'Bonfire Games Pass', usdMinor: 1499, cycle: 'monthly', daysUntilBill: 22, createdDaysAgo: 330, lastUsedDaysAgo: 5, useCount: 77, cancelPath: 'bonfire/pass', cancelNote: 'Store settings → Subscriptions', pastPrices: [{ fromUsdMinor: 1299, daysAgo: 2 }] },
  { name: 'Mausoleum Backup', usdMinor: 9900, cycle: 'yearly', daysUntilBill: 300, createdDaysAgo: 420, lastUsedDaysAgo: 60, useCount: 3, cancelPath: 'mausoleum/plan', cancelNote: 'Downgrade to the free vault before renewal' },
  { name: 'Skeleton Key Vault', usdMinor: 3600, cycle: 'yearly', daysUntilBill: 58, createdDaysAgo: 1100, lastUsedDaysAgo: 0, useCount: 1203, cancelPath: 'skeletonkey/billing', cancelNote: 'Export the vault first, then Billing → Switch to free', pastPrices: [{ fromUsdMinor: 2800, daysAgo: 500 }] },
  { name: 'Wisp Wellness', usdMinor: 1299, cycle: 'monthly', daysUntilBill: 5, createdDaysAgo: 200, lastUsedDaysAgo: 31, useCount: 41, cancelPath: 'wisp/membership', cancelNote: 'App → Me → Membership → Stop renewing' },
  { name: 'Tongues of the Dead', usdMinor: 8399, cycle: 'yearly', daysUntilBill: 210, createdDaysAgo: 155, lastUsedDaysAgo: 29, useCount: 96, cancelPath: 'tongues/plan', cancelNote: 'Web only — the phone app hides the cancel button' },
  { name: 'Black Cat Kibble', usdMinor: 5420, cycle: 'monthly', daysUntilBill: 7, createdDaysAgo: 400, lastUsedDaysAgo: 3, useCount: 13, cancelPath: 'blackcat/deliveries', cancelNote: 'Skip or cancel by Thursday 6 pm or the next bag ships', pastPrices: [{ fromUsdMinor: 4800, daysAgo: 160 }, { fromUsdMinor: 5150, daysAgo: 10 }] },
  { name: 'Nightshade Roasters', usdMinor: 2200, cycle: 'monthly', daysUntilBill: 13, createdDaysAgo: 280, lastUsedDaysAgo: 4, useCount: 18, cancelPath: 'nightshade/subscription', cancelNote: 'Loyalty discount applied — cancelling loses it', pastPrices: [{ fromUsdMinor: 2400, daysAgo: 4 }] },
  { name: 'Familiar Mobile', usdMinor: 3500, cycle: 'monthly', daysUntilBill: 6, createdDaysAgo: 1460, lastUsedDaysAgo: 0, useCount: 980, cancelPath: 'familiar/plan', cancelNote: 'Port the number out first, then close the line' },
  { name: 'Tombstone Domains', usdMinor: 1499, cycle: 'yearly', daysUntilBill: 351, createdDaysAgo: 1200, lastUsedDaysAgo: 200, useCount: 4, cancelPath: 'tombstone/renewals', cancelNote: 'Turn off auto-renew; the name stays yours until it expires', pastPrices: [{ fromUsdMinor: 1299, daysAgo: 380 }] },
  { name: 'Eclipse Sports Live', usdMinor: 3999, cycle: 'monthly', daysUntilBill: 14, createdDaysAgo: 340, lastUsedDaysAgo: 2, useCount: 57, cancelPath: 'eclipse/account', cancelNote: 'Pause for the off-season instead of cancelling', pastPrices: [{ fromUsdMinor: 3499, daysAgo: 20 }] },
  { name: 'Oracle Familiar AI', usdMinor: 2000, cycle: 'monthly', daysUntilBill: 25, createdDaysAgo: 5, lastUsedDaysAgo: 0, useCount: 64, cancelPath: 'oracle/billing', cancelNote: 'Settings → Plan → Downgrade to free' },
  { name: "Crow's Nest Coworking", usdMinor: 14900, cycle: 'monthly', daysUntilBill: 3, createdDaysAgo: 610, lastUsedDaysAgo: 2, useCount: 188, cancelPath: 'crowsnest/desk', cancelNote: 'Give 30 days written notice to the front desk' },
  { name: 'Sock Séance Club', usdMinor: 1100, cycle: 'monthly', daysUntilBill: 30, createdDaysAgo: 40, lastUsedDaysAgo: null, useCount: 0, cancelPath: 'sockseance/club', cancelNote: 'A gift membership — ask the giver before cancelling' },
  { name: 'The Midnight Society of Unread Novels', usdMinor: 1800, cycle: 'monthly', daysUntilBill: 20, createdDaysAgo: 500, lastUsedDaysAgo: 38, useCount: 22, cancelPath: 'midnightsociety/membership', cancelNote: 'Members leave at the monthly meeting or by letter to the secretary' },
  { name: 'Hellfire Hosting', usdMinor: 11988, cycle: 'yearly', daysUntilBill: 45, createdDaysAgo: 900, lastUsedDaysAgo: 9, useCount: 31, cancelPath: 'hellfire/billing', cancelNote: 'Move the sites first — cancelling deletes them the same day', pastPrices: [{ fromUsdMinor: 8988, daysAgo: 410 }, { fromUsdMinor: 10788, daysAgo: 45 }] },
  { name: 'Gargoyle Car Wash', usdMinor: 1999, cycle: 'monthly', daysUntilBill: 18, createdDaysAgo: 95, lastUsedDaysAgo: 15, useCount: 9, cancelPath: 'gargoyle/membership', cancelNote: 'Cancel at the kiosk — the app can only pause' },
  { name: 'Fresh Grave Photo', usdMinor: 999, cycle: 'monthly', daysUntilBill: 29, createdDaysAgo: 0, lastUsedDaysAgo: null, useCount: 0, cancelPath: 'freshgrave/trial', cancelNote: 'Free trial — cancel before the first charge' },
  { name: 'Shroud Shield Antivirus', usdMinor: 4999, cycle: 'yearly', daysUntilBill: 31, createdDaysAgo: 760, lastUsedDaysAgo: 120, useCount: 2, cancelPath: 'shroud/renewal', cancelNote: 'Uninstalling does not stop renewal — turn it off online', pastPrices: [{ fromUsdMinor: 3999, daysAgo: 395 }] },
  // Already in the graveyard, buried at different times.
  { name: 'Mummy Meal Kit', usdMinor: 7995, cycle: 'monthly', daysUntilBill: 10, createdDaysAgo: 230, lastUsedDaysAgo: 33, useCount: 15, cancelPath: 'mummy/plan', cancelNote: 'Cancelled — the last box already shipped', pastPrices: [{ fromUsdMinor: 6995, daysAgo: 50 }], buriedDaysAgo: 0 },
  { name: 'Poltergeist Plus', usdMinor: 999, cycle: 'monthly', daysUntilBill: 9, createdDaysAgo: 180, lastUsedDaysAgo: 70, useCount: 6, cancelPath: 'poltergeist/cancel', cancelNote: 'Cancelled online — confirm the email arrived', buriedDaysAgo: 2 },
  { name: 'Haunted Hotline', usdMinor: 2999, cycle: 'monthly', daysUntilBill: 14, createdDaysAgo: 260, lastUsedDaysAgo: 90, useCount: 2, cancelPath: 'hotline/stop', cancelNote: 'Phone line only, weekdays 9–5', buriedDaysAgo: 6 },
  { name: 'Zombie Zine', usdMinor: 4500, cycle: 'yearly', daysUntilBill: 120, createdDaysAgo: 400, lastUsedDaysAgo: 150, useCount: 1, cancelPath: 'zombie/unsubscribe', cancelNote: 'Reply STOP to the renewal email', buriedDaysAgo: 12 },
  { name: 'Moonbeam Magazine', usdMinor: 2400, cycle: 'yearly', daysUntilBill: 70, createdDaysAgo: 800, lastUsedDaysAgo: 140, useCount: 6, cancelPath: 'moonbeam/subscriptions', cancelNote: 'Print edition — call the circulation desk', buriedDaysAgo: 40 },
  { name: 'Cobweb Cloud Gaming', usdMinor: 1699, cycle: 'monthly', daysUntilBill: 21, createdDaysAgo: 500, lastUsedDaysAgo: 230, useCount: 30, cancelPath: 'cobweb/account', cancelNote: 'Cancelled after the free month ran out', buriedDaysAgo: 180 },
];

/** Every dummy spirit for the auto-filled first visit (core six + extras). */
export const FULL_SEEDS: DemoSeed[] = [
  ...DEMO_SEEDS.map((s) => ({ ...s, useCount: CORE_USE_COUNTS[s.name] })),
  ...EXTRA_SEEDS,
];

/** Names of the full dummy ledger, used to tell a pure-dummy ledger from one with the user's own spirits. */
export const DUMMY_NAMES: ReadonlySet<string> = new Set(FULL_SEEDS.map((s) => s.name));

const SCALE: Record<Currency, number> = { USD: 1, EUR: 1, GBP: 1, KRW: 10, JPY: 1 };

function isoDaysAgo(now: string, days: number): string {
  return new Date(Date.parse(now) - days * DAY_IN_MS).toISOString();
}

export function buildDemo(ctx: Ctx, currency: Currency, firstPosition: number, seeds: DemoSeed[] = DEMO_SEEDS): { subs: Subscription[]; priceChanges: PriceChange[] } {
  const scale = SCALE[currency];
  const subs: Subscription[] = [];
  const priceChanges: PriceChange[] = [];
  seeds.forEach((seed, index) => {
    const next = addDays(ctx.today, seed.daysUntilBill);
    const ymd = parseLocalDate(next)!;
    const id = ctx.newId();
    subs.push({
      id,
      name: seed.name,
      amountMinor: seed.usdMinor * scale,
      cycle: seed.cycle,
      nextBillingDate: next,
      anchorDay: ymd.d,
      anchorMonth: ymd.m,
      status: seed.buriedDaysAgo === undefined ? 'active' : 'buried',
      position: firstPosition + index,
      lastUsedAt: seed.lastUsedDaysAgo === null ? null : isoDaysAgo(ctx.now, seed.lastUsedDaysAgo),
      useCount: seed.lastUsedDaysAgo === null ? 0 : seed.useCount ?? 3 + index,
      buriedAt: seed.buriedDaysAgo === undefined ? null : isoDaysAgo(ctx.now, seed.buriedDaysAgo),
      cancelUrl: `https://example.com/${seed.cancelPath}`,
      cancelNote: seed.cancelNote,
      createdAt: isoDaysAgo(ctx.now, seed.createdDaysAgo),
      updatedAt: ctx.now,
    });
    const steps = [...(seed.pastPrices ?? [])].sort((a, b) => b.daysAgo - a.daysAgo);
    steps.forEach((step, i) => {
      priceChanges.push({
        id: ctx.newId(),
        subscriptionId: id,
        oldAmountMinor: step.fromUsdMinor * scale,
        newAmountMinor: (steps[i + 1]?.fromUsdMinor ?? seed.usdMinor) * scale,
        changedAt: isoDaysAgo(ctx.now, step.daysAgo),
      });
    });
  });
  return { subs, priceChanges };
}
