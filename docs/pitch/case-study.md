# Case study outline: Cutest Pet in Marathon County, 2026

For the `/for-newsrooms/` page and the pitch to other newsrooms. Every blank
is filled on or after Dec. 22, 2026, from the source named beside it. Nothing
here is a result yet; no figure goes in that the database or Stripe cannot
back.

Working headline (pick once the numbers are in):
"A [N]-person newsroom ran a 42-day pet contest. It raised $[X] for a local
shelter and added [N] newsletter readers."

## 1. The one-line result

Three figures, large, in this order. They are the whole pitch for a skimmer.

| Figure | Source |
|---|---|
| Dollars to the shelter | `shelter_payouts` (Wrap-up tab, payout statement) |
| New newsletter sign-ups | `newsletter_signups` (Wrap-up tab, newsletter export; count only) |
| Pets entered | approved entries, archive export |

## 2. The newsroom

- Wausau Pilot & Review: nonprofit, hyperlocal, Wausau, Wis. Audience size
  and newsletter list size before the contest. *Source: Shereen.*
- Staff who touched the contest and roughly how many hours a week.
  *Source: Shereen and Rowan. Ask now, while it is fresh.*
- Why a pet contest: reader participation, a shelter partner, revenue that
  is not advertising.

## 3. The format, in five lines

- Entries: Nov. 10 to 20. Open Round: Nov. 21 to Dec. 4. Last Chance for the
  final seed. Four bracket rounds of four days. Champion: Dec. 21. 42 days.
- Readers buy vote packs; one free vote a day per verified address.
- Totals reset every round, so no pet is ever out of reach.
- No prize: a title only. Proceeds after refunds are shared with the shelter.
- Embedded on the newsroom's own WordPress page; no app, no account.

## 4. The numbers

### Participation
| Figure | Source |
|---|---|
| Entries submitted / approved / rejected | `entries` by status, archive export |
| Towns represented | archive export |
| Total votes, paid and free | `round_results` summed over rounds |
| Free voters (count of verified addresses) | Free votes tab |
| Busiest hour and day | `entry_round_hourly` |

### Money
| Figure | Source |
|---|---|
| Gross vote-pack sales | `payout_statement` |
| Refunds | `payout_statement` |
| Card fees (the newsroom's cost) | Stripe balance report |
| Shelter share, newsroom share | `shelter_payouts`, `payout_statement` |
| Sales by round | `round_revenue` |
| Sales by pack; most popular pack | `pack_revenue` |
| Number of packs sold; average sale | `contest_stats`, `pack_revenue` |
| Share of packs from owners' links | `entry_referrals` |
| Sponsor match and Double Vote Hours revenue, if any | Packs & bonuses tab |

### Audience
| Figure | Source |
|---|---|
| Newsletter sign-ups from the contest | `newsletter_signups` |
| Page views of the contest page over the 42 days | WPR's analytics. *Shereen.* |
| Reach of the reels and social posts | platform insights. *Shereen.* |
| Buyers who opted into "plays again" notes | `buyer_notices` count |

### Running it
| Figure | Source |
|---|---|
| Moderation: median time from entry to decision | `entries` timestamps |
| Late payments refunded automatically | `late_confirmations` history |
| Disqualifications and withdrawals | Moderation tab log |
| Chargebacks | Stripe |
| Outages or incidents, honestly | Health tab alerts, our notes |

## 5. Three moments

Short, each with a picture. Candidates; choose after the Championship.

- The closest matchup of the bracket (margin from `round_results`).
- The Last Chance race for the final seed.
- The live reveal on Dec. 21.

## 6. What the shelter got

- Moments Foster Care, Hatley, Wis.: the amount, and what it pays for in
  their words. *One quote, requested and approved by them.*
- Adoptable pets shown beside the contest ("Meet a pet"), and any adoptions
  they attribute to it. Only if they can say so themselves.

## 7. What we would do differently

Credibility comes from this section. Draft list, to confirm:

- 42 days was the newsroom's choice; the design target is two and a half
  weeks. Say which we would recommend and why, once we know how the last
  two weeks sold compared with the first.
- Anything that needed a fix mid-contest (the schedule move on Nov. 8, the
  ad over the adoption pop-up).
- What staff found tedious.

## 8. What it takes to run one

- Accounts the newsroom owns: Supabase, Stripe, Resend. Money never passes
  through WPR.
- Setup time, measured. *Blocked on the setup script's first real run.*
- Monthly running cost during a contest. *From WPR's own invoices.*
- Counsel: each newsroom confirms its own state's rules on paid voting and
  on sales that benefit a charity. WPR's review covers Wisconsin only.
- Time zone: Central only today; other zones after the January work.

## 9. The ask

Price, what setup and support include, and how to book a walkthrough.
*Open: product name, price, support terms.*

## Before publishing

- Pet names and photos: check the entry rights wording covers showing them
  to other newsrooms; if not, ask the owners of the pets we feature.
- No owner, buyer or voter is named or countable down to a person. Counts
  under 5 are left out.
- Never "donation" or "prize". Vote packs; title.
- Shereen and the shelter each approve their own quotes and figures.
- Personal data is erased in a year; every figure above survives that,
  because none depends on a name or address.

## To collect before Dec. 21 (cannot be recovered later)

- Newsletter list size and site traffic as of Nov. 9, for the before/after.
- Staff hours, week by week.
- Screenshots of the live page at its busiest: Championship day, the reveal.
- Platform insights for each reel while they are still in the 28-day window.
