/* Study Library ranking: which notes and past papers surface first. Upvotes count once each; peer ratings push a file
   up (4–5 stars) or down (1–2 stars) by how many students rated it; ratings from ID-verified students and the team's
   Verified badge add a little more. Pure, no DOM. */

export type Ranked = { votes?: number | string | null; rating?: number | string | null; ratings?: number | string | null; verified_ratings?: number | string | null; verified?: boolean | null; created_at?: string | null };

export function score(r: Ranked): number {
  const n = Number(r.ratings) || 0, avg = Number(r.rating) || 0;
  return (Number(r.votes) || 0) + (n ? (avg - 3) * Math.min(n, 30) : 0) + 0.5 * (Number(r.verified_ratings) || 0) + (r.verified ? 3 : 0);
}

/** Best first; ties go to the newer file. */
export const byBest = (a: Ranked, b: Ranked): number => score(b) - score(a) || new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();

/** "4.5" or "" when nobody has rated it. */
export const stars = (r: Ranked): string => (Number(r.ratings) ? (Number(r.rating) || 0).toFixed(1) : "");
