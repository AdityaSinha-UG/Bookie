// lib/memes.ts
// Bookie's meme cards and Bollywood voice notes, and WHEN to send each one.
//
// How to change memes:
//   1. Drop image files (png/jpg/webp/gif) into public/memes/img (delete the ones you don't want).
//   2. Optional but better: add a line for each file in MEME_IMAGES below, saying what it shows
//      and which moments it fits. Files without a line still work: their name is used as the caption
//      and keywords in the name decide the moment (e.g. "discount-wala.png" -> discount ask).
//   3. Restart npm run dev.
// Both the AI (Gemini/Claude) and the no-key mode pick memes from this list by moment.
import "server-only";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

/** The situations Bookie reacts to. The AI only sends a meme whose moments match what's happening. */
export const MOMENTS = {
  greeting: "customer just said hi or started chatting",
  "discount-ask": "customer asks for a discount the first or second time",
  "heavy-haggle": "customer keeps bargaining hard, asks again and again",
  "crazy-demand": "unrealistic ask, e.g. 80% off, free skydive, Everest tomorrow",
  "too-expensive": "customer says it's too costly, no budget, broke",
  "wants-free": "customer wants something for free",
  timepass: "chatting for fun with no plan to book",
  "timepass-final": "long timepass chat, last roast before moving on",
  booked: "a booking was just confirmed",
  excited: "customer is super excited or hyped",
  hype: "selling an activity or weekend plan, adventure vibes",
  "beautiful-place": "showing or talking about a beautiful place, customer compliments",
  "under-age": "customer is too young (or too old) for the activity",
  "rules-say-no": "a rule blocks the request (weight, group size, ID)",
  "bad-weather": "rain, wind or storm, trip may be rescheduled",
  "slot-full": "the slot or day is full",
  sad: "something disappointing: declined, cancelled, refund",
  "too-hard": "customer picks something too tough for their fitness or experience",
  scared: "customer is nervous or scared to try",
  gibberish: "message makes no sense or is random",
  "rude-playful": "customer is rude but clearly joking (only when roasting is allowed)",
  waiting: "customer is impatient, asking why no reply",
  "too-many-messages": "customer fires many messages or questions at once",
  "guarantee-ask": "customer wants a guarantee (weather, fun, refund, 'pakka?')",
  excuse: "customer gives an excuse like 'parents won't allow' or needs permission",
  "backing-out": "customer gets cold feet or wants to back out",
  "accepts-alternative": "customer settles for another slot, date or activity",
  "big-spend": "big group or expensive booking, customer flexing money",
} as const;
export type Moment = keyof typeof MOMENTS;

export type MediaKind = "image" | "audio";
export type Meme = {
  id: string;
  kind: MediaKind;
  url: string;
  caption: string;
  /** What the meme shows / says, so the AI understands the joke. */
  shows: string;
  moments: Moment[];
};

// ---- Voice notes (Bollywood clips). These stay. ----
export const VOICE_NOTES: Meme[] = [
  { id: "omg-wow", kind: "audio", url: "/memes/audio/omg-wow.mp3", caption: "OMG wow 🤩", shows: "excited 'OMG wow' shout", moments: ["booked", "excited"] },
  { id: "moye-moye", kind: "audio", url: "/memes/audio/moye-moye.mp3", caption: "Moye moye 🥲", shows: "sad 'moye moye' song", moments: ["sad", "slot-full"] },
  { id: "hey-prabhu", kind: "audio", url: "/memes/audio/hey-prabhu.mp3", caption: "Hey Prabhu 🙏", shows: "'Hey Prabhu, ye kya hua' despair", moments: ["heavy-haggle"] },
  { id: "kehna-kya-chahte-ho", kind: "audio", url: "/memes/audio/kehna-kya-chahte-ho.mp3", caption: "Aap kehna kya chahte ho? 🤔", shows: "'aap kehna kya chahte ho' confusion", moments: ["gibberish", "rude-playful"] },
  { id: "aloo-sona-machine", kind: "audio", url: "/memes/audio/aloo-sona-machine.mp3", caption: "Aloo daalo, sona niklega 🥔✨", shows: "'put potato in, gold comes out' machine speech", moments: ["crazy-demand"] },
  { id: "uthale-re-baba", kind: "audio", url: "/memes/audio/uthale-re-baba.mp3", caption: "Uthale re baba 😩", shows: "'uthale re baba' from Hera Pheri", moments: ["timepass-final"] },
  { id: "so-beautiful", kind: "audio", url: "/memes/audio/so-beautiful.mp3", caption: "So beautiful, so elegant ✨", shows: "'so beautiful, so elegant, just looking like a wow'", moments: ["beautiful-place", "excited"] },
];

// ---- Meme cards. Describe each file here (anything not listed is picked up automatically). ----
type MemeFile = { id: string; file: string; caption: string; shows: string; moments: Moment[] };
export const MEME_IMAGES: MemeFile[] = [
  { id: "dedh-sau-rupaya-dega", file: "dedh-sau-rupaya-dega.gif", caption: "Dedh sau rupaya dega? 😏", shows: "Phir Hera Pheri GIF, lowball 'will you pay 150 rupees?'", moments: ["discount-ask", "heavy-haggle"] },
  { id: "amir-bano-amir", file: "amir-bano-amir.jpg", caption: "Amir bano amir! 💸", shows: "Akshay: 'become rich, when will you drop these poor-people habits?'", moments: ["heavy-haggle", "too-expensive"] },
  { id: "kya-karenge-itni-dhanrashi", file: "kya-karenge-itni-dhanrashi.jpg", caption: "Kya karenge aap itni dhanrashi ka? 🤑", shows: "Amitabh on KBC: 'what will you do with so much money?' (saving money instead of living)", moments: ["too-expensive"] },
  { id: "25-din-mai-paisa-double", file: "25-din-mai-paisa-double.jpg", caption: "25 din mai paisa double 😂", shows: "Phir Hera Pheri get-rich-quick scheme", moments: ["crazy-demand"] },
  { id: "kuch-to-sharam-karo", file: "kuch-to-sharam-karo.jpg", caption: "Kuch to sharam karo janab 🙏", shows: "Jolly LLB lawyer begging 'have some shame'", moments: ["crazy-demand", "wants-free"] },
  { id: "guarantee-nahi-de-sakta", file: "guarantee-nahi-de-sakta.jpg", caption: "Iski guarantee me nahi de sakta 😅", shows: "Johnny Lever: 'I can't guarantee this'", moments: ["guarantee-ask", "bad-weather"] },
  { id: "bilkul-risk-nahi-lene-ka", file: "bilkul-risk-nahi-lene-ka.jpg", caption: "Bilkul risk nahi lene ka 🙅", shows: "Paresh Rawal: 'don't take any risk at all'", moments: ["bad-weather", "rules-say-no"] },
  { id: "abba-nahi-manenge", file: "abba-nahi-manenge.jpg", caption: "Abba nahi manenge 😬", shows: "3 Idiots Farhan: 'dad won't agree'", moments: ["excuse", "under-age"] },
  { id: "mujhe-ghar-jaana-hai", file: "mujhe-ghar-jaana-hai.jpg", caption: "Mujhe ghar jaana hai 😭", shows: "Alia crying 'I want to go home'", moments: ["scared", "backing-out"] },
  { id: "ye-bhi-theek-hai", file: "ye-bhi-theek-hai.jpg", caption: "Ye bhi theek hai 🙂", shows: "Mirzapur Compounder smiling 'this is fine too'", moments: ["accepts-alternative"] },
  { id: "kyu-hilaa-daala-na", file: "kyu-hilaa-daala-na.jpg", caption: "Kyu, hilaa daala na? 😎", shows: "Rajinikanth on the phone: 'shook you, didn't I?'", moments: ["booked", "excited"] },
  { id: "paisa-hi-paisa-hoga", file: "paisa-hi-paisa-hoga.jpg", caption: "Paisa hi paisa hoga 🤩", shows: "Phir Hera Pheri trio dreaming of money", moments: ["big-spend", "booked"] },
  { id: "money-follows-my-brother", file: "money-follows-my-brother.jpg", caption: "Money follows my brother 😎", shows: "Ravi Kishan flexing 'money follows me'", moments: ["big-spend"] },
  { id: "sans-toh-lene-de", file: "sans-toh-lene-de.jpg", caption: "Sans toh lene de bey 😮‍💨", shows: "stand-up comic: 'let me breathe, man'", moments: ["too-many-messages", "waiting"] },
  { id: "chakkar-aane-laga", file: "chakkar-aane-laga.jpg", caption: "Arey mujhe chakkar aane laga hai 😵", shows: "Akshay in Welcome feeling dizzy", moments: ["gibberish", "timepass"] },
  { id: "underground-hone-ka-samay", file: "underground-hone-ka-samay.jpg", caption: "Ab underground hone ka samay aa gaya 🫣", shows: "Gangs of Wasseypur Sardar Khan hiding: 'time to go underground'", moments: ["timepass-final", "heavy-haggle"] },
  { id: "kaun-bhauk-raha-hai", file: "kaun-bhauk-raha-hai.jpg", caption: "Kaun bhauk raha hai? 😤", shows: "SRK covered in mud: 'who is barking, so rude'. Savage, ONLY for a rude customer who is clearly joking", moments: ["rude-playful"] },
];

// Keywords in a file name -> moment, for images that aren't described above.
const KEYWORDS: [RegExp, Moment][] = [
  [/discount|malik|boss|puchna|offer/i, "discount-ask"],
  [/bargain|haggle|mol|sarojini|kam-?kar/i, "heavy-haggle"],
  [/free|muft|chandan/i, "wants-free"],
  [/budget|broke|paisa|money|expensive|mehenga|garib/i, "too-expensive"],
  [/crazy|sona|gold|pagal|impossible/i, "crazy-demand"],
  [/timepass|bored|faltu/i, "timepass"],
  [/book|confirm|done|pakka|deal/i, "booked"],
  [/wow|excite|party|hype|lets-?go|chalo/i, "excited"],
  [/age|rule|niyam|kanoon/i, "rules-say-no"],
  [/rain|weather|mausam|storm|baarish/i, "bad-weather"],
  [/full|housefull|sold/i, "slot-full"],
  [/sad|cry|rona|moye|dukh/i, "sad"],
  [/hard|tough|fit|gym|everest/i, "too-hard"],
  [/scared|dar|darr|fear|nervous/i, "scared"],
  [/confus|kya|samajh|what/i, "gibberish"],
  [/wait|reply|late|intezaar/i, "waiting"],
  [/hi|hello|namaste|welcome/i, "greeting"],
  [/raft|trek|camp|jump|sky|paraglid|scuba|adventure|mountain|beach/i, "hype"],
];

const IMG_DIR = path.join(process.cwd(), "public", "memes", "img");
const IMG_EXT = /\.(png|jpe?g|webp|gif)$/i;

function loadImages(): Meme[] {
  let files: string[] = [];
  try {
    files = existsSync(IMG_DIR) ? readdirSync(IMG_DIR).filter((f) => IMG_EXT.test(f)) : [];
  } catch {
    files = [];
  }
  const described = MEME_IMAGES.filter((m) => files.includes(m.file)).map((m) => ({
    id: m.id,
    kind: "image" as const,
    url: `/memes/img/${encodeURIComponent(m.file)}`,
    caption: m.caption,
    shows: m.shows,
    moments: m.moments,
  }));
  const known = new Set(MEME_IMAGES.map((m) => m.file));
  const auto = files
    .filter((f) => !known.has(f))
    .map((f) => {
      const base = f.replace(IMG_EXT, "");
      const words = base.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
      const moments = [...new Set(KEYWORDS.filter(([re]) => re.test(base)).map(([, m]) => m))];
      return {
        id: base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meme",
        kind: "image" as const,
        url: `/memes/img/${encodeURIComponent(f)}`,
        caption: `${words.charAt(0).toUpperCase()}${words.slice(1)} 😄`,
        shows: words,
        moments: (moments.length ? moments : ["timepass"]) as Moment[],
      };
    });
  return [...described, ...auto];
}

/** Every meme and voice note available right now (images that were deleted from the folder are skipped). */
export const MEMES: Meme[] = [...VOICE_NOTES, ...loadImages()];

export function memeById(id: string): Meme | undefined {
  return MEMES.find((m) => m.id === id);
}

/**
 * Pick something that fits the moment. `prefer` picks the kind first and falls back to the other kind.
 * Returns null when nothing fits (then no meme is sent, which is fine).
 */
export function memeFor(moment: Moment, prefer?: MediaKind, avoid: string[] = []): Meme | null {
  const fits = MEMES.filter((m) => m.moments.includes(moment) && !avoid.includes(m.url));
  if (!fits.length) return null;
  const preferred = prefer ? fits.filter((m) => m.kind === prefer) : fits;
  const pool = preferred.length ? preferred : fits;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** One line per meme for the AI: id, what it shows, when to send it. */
export function memeCatalogueForAI(): string {
  return MEMES.map((m) => `${m.id} [${m.kind === "audio" ? "voice note" : "meme"}] shows: ${m.shows}. Send when: ${m.moments.map((x) => MOMENTS[x]).join(" / ")}`).join("\n");
}
