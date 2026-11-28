/** Maps a store category + app name onto one affiliate vertical. */
const IGAMING = /casino|slots?\b|777|\bbet\b|bet(ting|s)?\b|sportsbook|rummy|poker|teen ?patti|lotter|jackpot|bingo|roulette|fantasy (sport|cricket|football)|pick'?em|wager/i;
const BY_CATEGORY: [RegExp, string][] = [
  [/casino/i, "iGaming"],
  [/finance|business/i, "Finance"],
  [/shopping/i, "E-commerce"],
  [/food|drink/i, "Food & Delivery"],
  [/travel|navigation|maps|auto|vehicles/i, "Travel & Mobility"],
  [/social|dating|communication/i, "Social & Dating"],
  [/health|fitness|medical/i, "Health & Fitness"],
  [/education|books|reference/i, "Education"],
  [/games?/i, "Gaming"],
  [/entertainment|music|video|photo|sports|news|comics/i, "Entertainment"],
  [/utilit|tools|productivity|personalization|weather/i, "Utilities"],
];
const BY_NAME: [RegExp, string][] = [
  [/bank|banco|\bpay\b|payment|loan|credit|wallet|invest|trading|trade\b|crypto|insur|money|cash|finance|broker|forex/i, "Finance"],
  [/shop|store\b|mall|deals|market|outlet|fashion/i, "E-commerce"],
  [/food|delivery|eats|pizza|burger|restaurant|grocery/i, "Food & Delivery"],
  [/taxi|ride|travel|flight|hotel|booking|trip|airline|\bcab\b/i, "Travel & Mobility"],
  [/vpn|cleaner|browser|scanner|antivirus|keyboard|launcher/i, "Utilities"],
  [/dating|chat|meet\b|social/i, "Social & Dating"],
  [/stream|video|music|movie|\btv\b|radio/i, "Entertainment"],
];

export function verticalFor(category: string | null | undefined, name: string): string {
  if (IGAMING.test(name)) return "iGaming";
  if (category) for (const [re, v] of BY_CATEGORY) if (re.test(category)) return v;
  for (const [re, v] of BY_NAME) if (re.test(name)) return v;
  return "Other";
}
