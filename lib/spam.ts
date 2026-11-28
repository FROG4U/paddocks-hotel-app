/**
 * Telling a real enquiry from the rubbish.
 *
 * The honeypot on the contact form only catches the crude bots. What gets
 * through is marketing: web design offers, SEO pitches, crypto, and the rest.
 * They have a particular shape, and a guest asking about a room looks nothing
 * like them.
 *
 * Nothing here deletes anything. A message that scores badly is filed under
 * Spam, where it can be read and put back with one press. Being wrong should
 * cost the hotel a click, never a booking.
 */

const SPAM_PHRASES: [RegExp, number, string][] = [
  [/\b(seo|search engine optimi[sz]|backlink|link building|guest post)\b/i, 4, "SEO pitch"],
  [/\b(rank(ing)? (higher|on|in) google|first page of google|google ranking)\b/i, 4, "SEO pitch"],
  [/\b(web ?site (design|development|redesign)|mobile app development|app development) (services|company|agency)\b/i, 4, "web design pitch"],
  [/\b(digital marketing|lead generation|increase (your )?(traffic|sales|visibility))\b/i, 3, "marketing pitch"],
  [/\b(crypto ?currency|bitcoin|ethereum|forex|binary option|trading signals)\b/i, 4, "crypto or trading"],
  [/\b(casino|betting|viagra|cialis|escort service|porn)\b/i, 5, "adult or gambling"],
  [/\b(loan offer|investment opportunity|make money (online|fast)|work from home)\b/i, 4, "money scheme"],
  [/\b(dear (sir|madam)( or madam)?|dear sir\/madam|to whom it may concern)\b/i, 2, "circular opening"],
  [/\b(business proposal|partnership proposal|collaboration opportunity)\b/i, 3, "cold pitch"],
  [/\bi (came across|was browsing|stumbled upon|visited) your (web ?site|page)\b/i, 3, "cold pitch"],
  [/\b(your (web ?site|site) (is not|isn't|does not|doesn't) (rank|appear|show))\b/i, 4, "SEO pitch"],
  [/\b(limited time offer|act now|100% free|risk.?free|no obligation)\b/i, 2, "sales language"],
  [/\b(unsubscribe|opt.?out) (from )?(this|our) (list|email)\b/i, 3, "bulk mail"],
  [/\b(telegram|whats ?app) (me|us|channel)\b/i, 3, "contact-me-elsewhere"],
];

// What a real enquiry to a hotel and restaurant actually talks about.
const GENUINE = /\b(room|rooms|stay|staying|night|nights|book|booking|reserv|availab|wedding|weddings|marry|table|dinner|lunch|breakfast|afternoon tea|party|parties|celebrat|function|ballroom|meeting|conference|guest|guests|bar|christening|anniversar|birthday|funeral|wake|menu|vegetarian|vegan|allerg|dog|dogs|parking|wheelchair|accessible|price|prices|quote|cost|check.?in|check.?out|cancel|deposit)\b/i;

const NON_LATIN = /[Ѐ-ӿ؀-ۿ一-鿿぀-ヿ]/;

export type SpamVerdict = { spam: boolean; score: number; reason: string };

export function scoreMessage(m: {
  name?: string; email?: string; phone?: string; subject?: string; body?: string;
}): SpamVerdict {
  const name = (m.name || "").trim();
  const email = (m.email || "").trim();
  const body = (m.body || "").trim();
  const all = `${name} ${m.subject || ""} ${body}`;

  let score = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => {
    score += n;
    if (!reasons.includes(why)) reasons.push(why);
  };

  // Links. A guest asking about a room almost never sends one; a pitch always does.
  const links = (body.match(/\b(https?:\/\/|www\.)\S+/gi) || []).length
    + (body.match(/\[url[=\]]/gi) || []).length;
  if (links === 1) add(2, "contains a link");
  else if (links === 2) add(4, "contains 2 links");
  else if (links > 2) add(6, `contains ${links} links`);

  if (/<a\s|<\/a>|\[url[=\]]|\[link[=\]]/i.test(body)) add(4, "contains link markup");

  let phraseHits = 0;
  for (const [re, pts, why] of SPAM_PHRASES) {
    if (re.test(all) && phraseHits < 3) { add(pts, why); phraseHits++; }
  }

  if (NON_LATIN.test(all)) add(4, "written in another alphabet");

  // A name that is really an advert, or a web address.
  if (/https?:|www\.|\.(com|net|ru|xyz|top|icu|shop)\b/i.test(name)) add(4, "web address in the name");
  if (name.length > 60) add(2, "unusually long name");

  if (/@(mail\.ru|yandex|qq\.com|163\.com|[a-z0-9-]*temp[a-z0-9-]*mail)/i.test(email)) {
    add(2, "throwaway email address");
  }

  const letters = body.replace(/[^a-z]/gi, "");
  if (letters.length > 40 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.6) {
    add(2, "shouting in capitals");
  }

  // The strongest signal of all, in the other direction: it reads like someone
  // actually asking the hotel something, and is not trying to send you away.
  const genuine = GENUINE.test(body);
  if (genuine && links === 0) score -= 4;
  else if (genuine) score -= 3;

  // Nothing about the hotel at all, and a link to somewhere else.
  if (!genuine && links > 0) add(2, "nothing about the hotel");

  const spam = score >= 5;
  return { spam, score, reason: spam ? reasons.join(", ") : "" };
}
