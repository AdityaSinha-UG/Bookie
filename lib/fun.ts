// lib/fun.ts
// Bookie's fun layer: meme + voice-note catalogue, mood memory, roast safety, haggle ladder, good-vibes perk.
// Everything here is plain code, so it works the same with Gemini, Claude or the no-key mode.
import "server-only";
import { supabase, type Customer } from "./supabase";

// ---------------------------------------------------------------------------
// Media catalogue lives in lib/memes.ts (what each meme shows + when to send it).
import { memeById, memeFor, type MediaKind, type Moment } from "./memes";
export { MEMES } from "./memes";

export type Media = { kind: MediaKind; url: string; caption?: string };

export function memeMedia(id: string): Media | null {
  const m = memeById(id);
  return m ? { kind: m.kind, url: m.url, caption: m.caption } : null;
}

/** A meme or voice note that fits this moment (null if none fits). */
export function momentMedia(moment: Moment, prefer?: MediaKind): Media | null {
  const m = memeFor(moment, prefer);
  return m ? { kind: m.kind, url: m.url, caption: m.caption } : null;
}

// ---------------------------------------------------------------------------
// Adventure photos: free image search (Openverse, no key needed). Falls back to local postcards.

const LOCAL_PHOTOS: Record<string, string> = {
  raft: "/memes/photos/rafting.jpg",
  trek: "/memes/photos/trek.jpg",
  hik: "/memes/photos/trek.jpg",
  paraglid: "/memes/photos/paragliding.jpg",
  camp: "/memes/photos/camping.jpg",
  sky: "/memes/photos/skydiving.jpg",
  bunge: "/memes/photos/bungee.jpg",
};

export async function findAdventurePhoto(query: string): Promise<Media | null> {
  const q = query.trim().slice(0, 80);
  if (!q) return null;
  try {
    const res = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=8&mature=false`, {
      headers: { "User-Agent": "bookie-demo/1.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = (await res.json()) as { results?: { url?: string; title?: string; creator?: string }[] };
      const pick = (data.results ?? []).filter((r) => r.url && /\.(jpe?g|png|webp)(\?|$)/i.test(r.url));
      if (pick.length) {
        const r = pick[Math.floor(Math.random() * Math.min(pick.length, 5))];
        return { kind: "image", url: r.url!, caption: `📸 ${r.title ?? q}${r.creator ? ` (by ${r.creator}, via Openverse)` : ""}` };
      }
    }
  } catch {
    // offline / blocked: use the local postcard
  }
  const key = Object.keys(LOCAL_PHOTOS).find((k) => q.toLowerCase().includes(k));
  return key ? { kind: "image", url: LOCAL_PHOTOS[key], caption: `📸 ${q}` } : null;
}

// ---------------------------------------------------------------------------
// Mood memory + roast safety

export type FunLevel = "off" | "light" | "roast";
export type FunState = {
  vibe: string;
  score: number;
  level: FunLevel;
  levelReason: string;
  haggleCount: number;
  timepassCount: number;
  isDiscountAsk: boolean;
  isConfused: boolean;
  isRude: boolean;
  isPlayful: boolean;
  perkPercent: number;
  perkJustGranted: boolean;
};

const RE = {
  discount: /discount|offer|cheaper|sasta|deal|negotiat|less price|kam (karo|kar do|kardo)|best price|coupon|\d+\s*%\s*(off|discount)|free me|free mein|muft/i,
  respect: /\b(ji|aap|aapka|aapko|please|pls|plz|thank|thanks|thanku|thank you|dhanyavad|dhanyawad|shukriya|sir|madam|ma'?am|beta|kindly)\b/i,
  playful: /haha|hehe|lol|lmao|rofl|😂|🤣|😜|😎|🤪|\bbro\b|\bbhai\b|\byaar\b|\bbhidu\b|roast|meme|mazak|mazaak|savage|chill/i,
  rude: /stupid|idiot|bakwas|bekaar|bekar|useless|shut up|chup|pagal|dumb|bewakoof|faltu|chutiya|nonsense|worst bot|bot hai kya/i,
  business: /\d|\b(am|pm|age|ages|yes|haan|ok|okay|confirm)\b|book|slot|price|cost|cancel|postpone|reschedul|refund|activit|trip|tour|payment|availab|rafting|trek|paraglid|skydiv|bungee|scuba|camp|kitna|kab|date|tomorrow|kal|sunday|saturday|weekend|people|log/i,
  confused: /samajh nahi|samajh ni|what is this|ye kya hai|kaise (karu|karte)|how (do|to) i|who are you|kaun ho|kya hai ye|help me|madad/i,
};

export function analyze(text: string) {
  const t = text.trim();
  return {
    isDiscountAsk: RE.discount.test(t),
    isRespectful: RE.respect.test(t),
    isPlayful: RE.playful.test(t),
    isRude: RE.rude.test(t),
    isBusiness: RE.business.test(t),
    isConfused: RE.confused.test(t) || /^\?+$/.test(t),
  };
}

/** Update the customer's mood memory for this message and decide how funny Bookie may be. */
export async function updateMood(customer: Customer, text: string): Promise<FunState> {
  const a = analyze(text);
  const c = {
    msg: (customer.msg_count ?? 0) + 1,
    haggle: (customer.haggle_count ?? 0) + (a.isDiscountAsk ? 1 : 0),
    timepass: (customer.timepass_count ?? 0) + (!a.isBusiness && !a.isConfused && !a.isDiscountAsk ? 1 : 0),
    playful: (customer.playful_count ?? 0) + (a.isPlayful ? 1 : 0),
    rude: (customer.rude_count ?? 0) + (a.isRude ? 1 : 0),
    respect: (customer.respect_count ?? 0) + (a.isRespectful ? 1 : 0),
  };
  const db = supabase();
  const { count: bookingCount } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("customer_id", customer.id);
  const { data: ageRow } = await db.from("bookings").select("ages").eq("customer_id", customer.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const age = Array.isArray(ageRow?.ages) && ageRow!.ages.length ? Number(ageRow!.ages[0]) : null;

  // Mood tag
  let vibe = "curious";
  if (c.rude >= 2) vibe = "rude";
  else if (c.haggle >= 2) vibe = "haggler";
  else if (c.timepass >= 3 && !bookingCount) vibe = "timepass";
  else if (c.respect >= 1 && c.rude === 0) vibe = "chill";
  else if (a.isConfused) vibe = "confused";
  // Goodwill score: respect and playing along go up, rudeness and endless timepass go down.
  const score = Math.max(-10, Math.min(10, c.respect * 2 + c.playful - c.rude * 3 - Math.max(0, c.timepass - 2) - Math.max(0, c.haggle - 2)));

  // Roast safety: roast only people who are clearly playing along.
  let level: FunLevel = "light";
  let levelReason = "friendly by default";
  if (customer.fun_mode === false) [level, levelReason] = ["off", "operator turned off fun mode for this customer"];
  else if (age !== null && (age < 18 || age > 30)) [level, levelReason] = ["light", `booked age ${age}, outside 18-30, so no roasting`];
  else if (a.isRespectful) [level, levelReason] = ["light", "respectful words (ji/aap/please), so no roasting"];
  else if (a.isConfused) [level, levelReason] = ["light", "customer looks confused, keep it simple"];
  else if (c.playful >= 1 || c.timepass >= 3 || (c.haggle >= 2 && c.playful >= 1)) [level, levelReason] = ["roast", "customer is playing along"];

  // Good-vibes perk: chill + respectful + a few messages, once per customer.
  let perkPercent = customer.perk_percent ?? 0;
  let perkJustGranted = false;
  const update: Record<string, unknown> = {
    msg_count: c.msg,
    haggle_count: c.haggle,
    timepass_count: c.timepass,
    playful_count: c.playful,
    rude_count: c.rude,
    respect_count: c.respect,
    vibe,
    vibe_score: score,
  };
  if (!customer.perk_note && perkPercent === 0 && c.respect >= 2 && c.rude === 0 && c.msg >= 3 && level !== "off") {
    perkPercent = 5;
    perkJustGranted = true;
    update.perk_percent = 5;
    update.perk_note = "Good vibes: 5% off the next booking";
  }
  await db.from("customers").update(update).eq("id", customer.id);
  Object.assign(customer, update);

  return {
    vibe,
    score,
    level,
    levelReason,
    haggleCount: a.isDiscountAsk ? c.haggle : 0,
    timepassCount: c.timepass,
    isDiscountAsk: a.isDiscountAsk,
    isConfused: a.isConfused,
    isRude: a.isRude,
    isPlayful: a.isPlayful,
    perkPercent,
    perkJustGranted,
  };
}

// ---------------------------------------------------------------------------
// Lines. Picked at random so the bot doesn't repeat itself.

export const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export const LINES = {
  greetFun: [
    "Aao kabhi haveli pe... matlab adventure pe 😎 I'm Bookie. Rafting, treks, paragliding, sab milega. Kya plan hai?",
    "Swagat nahi karoge hamara? 🙌 I'm Bookie, your adventure wala dost. Batao, kahan udna, behna ya chadhna hai?",
    "Hello hello! 👋 Bookie here. Weekend boring hai? Chalo usko trailer se blockbuster banate hain 🎬",
  ],
  haggle1: [
    "Itna discount? 🧐 Ruko zara, sabar karo... malik se puchna padega. I've asked the operator, update aata hi hoga!",
    "Discount ka sawaal hai, mazaak nahi 😤 Malik se baat kar raha hoon, tab tak chai pi lo ☕",
  ],
  haggle2: [
    "Bhai bhai bhai 😭 Ye adventure hai, Sarojini Nagar nahi! Operator ko already bata diya hai, wait karo.",
    "Dobara discount? 😂 Aapki bargaining dekh ke toh Sarojini wale aunty bhi resign kar dein.",
  ],
  haggle3: [
    "Hey Prabhu, ye kya hua 🙏 Teesri baar discount! Sun lo ye voice note, phir baat karte hain 😂",
    "Aloo daalo, sona niklega... aur discount daalo, adventure niklega? 🥔 Aisa nahi hota boss.",
  ],
  haggle4: (name: string) => [
    `Okay okay${name ? ` ${name}` : ""}, aapki mehnat dekh ke dil pighal gaya 🫠 Price same rahega, BUT pick one freebie:\n1️⃣ Free GoPro video of your ride\n2️⃣ Free mini photo shoot\n3️⃣ ₹200 off one add-on ride\nReply 1, 2 or 3 and I'll ask the operator to lock it 🔒`,
  ],
  timepassRoast: [
    "Itni baatein toh meri ex ne bhi nahi ki thi 😂 Book karna hai ya sirf vibe check?",
    "Aap toh full timepass mode mein ho 😎 Chalo ek kaam karo, ek booking karo, phir jitni marzi baat karo.",
    "Bhai ye chat hai, Netflix nahi 😭 Kuch book karein ya main bhi popcorn le aaun? 🍿",
  ],
  playful: [
    "Haha 😄 vibe toh match ho gayi! Ab bas ek adventure match karna hai. Rafting, trek ya paragliding?",
    "Arre waah, mood mein ho aap 😎 Is energy ko Rishikesh ki lehron pe waste karo, chat pe nahi!",
    "Lol 😂 main bhi bot hoon par weekend plans mere bhi solid hain. Aapke kya hain?",
  ],
  timepassFinal: ["Uthale re baba, uthale... mujhe nahi, kisi booking ko 😩 Seriously, ek trek toh bantaa hai!"],
  rudeRoast: [
    "Itna gussa? 😅 Lagta hai rafting ki zaroorat aapko sabse zyada hai, thanda paani sab thik kar dega 🌊",
    "Aap kehna kya chahte ho? 🤔 Pyaar se bolo, main free mein help karta hoon. Gaali se toh discount bhi bhaag jaata hai 😂",
  ],
  confused: [
    "Koi baat nahi, main help karta hoon 🙂 Bas itna batayein: kaunsi activity, kis din, kitne log? Ya aap chahein toh hamari team aapko call kar legi.",
  ],
  booked: [
    "Booking pakki! 🔥 Ab peeche hatna mana hai.",
    "Done! 🎉 Picture abhi baaki hai mere dost, aur aap hero ho.",
  ],
  underAge: ["Josh full hai, par rules bhi full hain 😅"],
  full: ["Moye moye 🥲 Ye slot full ho gaya."],
  perk: (pct: number) => `PS: Aap itne pyaar se baat karte ho ki aapko *Good Vibes discount* mil gaya 🫶 ${pct}% off your next booking, automatically applied!`,
  offTopic: [
    "Bhai main Bookie hoon, Shayar nahi 😂 Poem nahi, par ek mast trek zaroor de sakta hoon. Bolo?",
    "Ye mere syllabus ke bahar hai 📚 Main sirf adventures book karta hoon. Rafting chalein?",
  ],
};

// ---------------------------------------------------------------------------
// The plan for one reply: which line to lean on and which meme / voice note to attach.

export type FunPlan = {
  /** Instruction for the AI (Gemini/Claude). */
  hint: string;
  /** Ready-made text the no-key mode can use for this moment (null = answer normally). */
  line: string | null;
  media: Media[];
  /** True when the haggle ladder already asked the operator, so no new approval request. */
  skipApproval: boolean;
};

export function planFun(fun: FunState, text: string, customer: Customer): FunPlan {
  const name = customer.name?.split(" ")[0] ?? "";
  const plan: FunPlan = { hint: "", line: null, media: [], skipApproval: false };
  const add = (m: Media | null) => {
    if (m) plan.media.push(m);
  };
  if (fun.level === "off") {
    plan.hint = "FUN MODE IS OFF for this customer: be polite, plain and short. No jokes, no roasting, no memes.";
    return plan;
  }
  const roast = fun.level === "roast";
  const a = analyze(text);
  const pct = Number(text.match(/(\d{1,2})\s*%/)?.[1] ?? 0);

  if (fun.isDiscountAsk) {
    const n = fun.haggleCount;
    if (n <= 1) {
      plan.line = pick(LINES.haggle1);
      plan.hint = `First discount ask. Be funny ("malik se puchna padega" vibe), use request_operator_approval, never promise.`;
    } else if (n === 2) {
      plan.line = pick(LINES.haggle2);
      add(momentMedia(pct >= 30 ? "heavy-haggle" : "discount-ask", "image"));
      plan.skipApproval = true;
      plan.hint = "Second discount ask. The operator was already asked, do NOT create another approval. A meme is attached; make a punchy bargaining joke.";
    } else if (n === 3) {
      plan.line = !roast ? "Teesri baar discount? 😅 Price wahi rahega, par adventure full paisa vasool hai, promise!" : pct >= 40 ? LINES.haggle3[1] : LINES.haggle3[0];
      add(roast ? momentMedia(pct >= 40 ? "crazy-demand" : "heavy-haggle", "audio") : momentMedia("too-expensive", "image"));
      plan.skipApproval = true;
      plan.hint = `Third discount ask. Operator already asked, no new approval. A ${roast ? "Bollywood voice note" : "meme"} is attached; ${roast ? "roast their bargaining (savage but never abusive)" : "keep it light"}.`;
    } else {
      plan.line = LINES.haggle4(name)[0];
      plan.skipApproval = true;
      plan.hint =
        "Fourth+ discount ask. Price stays the same. Offer ONE freebie instead: free GoPro video, a mini photo shoot, or ₹200 off one add-on ride. When they pick, use request_operator_approval for that freebie.";
    }
  } else if (a.isRude) {
    if (roast) {
      plan.line = pick(LINES.rudeRoast);
      add(momentMedia("rude-playful", "audio"));
      plan.hint = "Customer is rude but playing around. Roast back with a Bollywood-style comeback, never insult family, looks, religion, caste or gender. Then steer to booking.";
    } else {
      plan.hint = "Customer sounds upset. Stay calm and kind, no jokes. Offer help or a call from the team.";
    }
  } else if (fun.isConfused) {
    plan.line = LINES.confused[0];
    plan.hint = "Customer looks confused (maybe new to chatbots or older). Simple words, no slang, no roasting. Offer that the team can call them.";
  } else if (!a.isBusiness && fun.timepassCount >= 3 && roast) {
    if (fun.timepassCount >= 5) {
      plan.line = LINES.timepassFinal[0];
      add(momentMedia("timepass-final", "audio"));
    } else {
      plan.line = pick(LINES.timepassRoast);
      if (fun.timepassCount === 3) add(momentMedia("timepass", "image"));
    }
    plan.hint = "Timepass customer chatting for fun, no booking. Full roast (savage, catchy, Bollywood references) but never abusive, then nudge to book.";
  } else if (!a.isBusiness && roast) {
    plan.line = pick(LINES.playful);
    plan.hint = "Customer is playing along. Banter back (funny, Gen-Z Hinglish), then nudge towards an adventure.";
  } else {
    plan.hint = roast
      ? "Customer is playing along: be naturally funny, Gen-Z Hinglish, light roasting allowed, Bollywood one-liners welcome. Still accurate and booking-focused."
      : "Be warm and a little fun (one light joke max), easy English/Hinglish. No roasting.";
  }
  if (fun.perkJustGranted) plan.hint += ` Also tell them warmly: they earned a Good Vibes discount of ${fun.perkPercent}% on their next booking for being so nice.`;
  return plan;
}
