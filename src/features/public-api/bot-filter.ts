const KNOWN_BOT_PATTERN =
  /bot|crawl|spider|slurp|mediapartners|bingpreview|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|discordbot|slackbot|applebot|duckduckbot|yandex|baiduspider|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|headlesschrome|lighthouse|pagespeed|pingdom|uptimerobot|github-camo|curl|wget|python-requests|go-http-client|httpie|postman|insomnia/i;

export function isKnownBot(userAgent: string | null): boolean {
  if (userAgent === null) {
    return true;
  }
  const trimmed = userAgent.trim();
  if (trimmed.length === 0) {
    return true;
  }
  return KNOWN_BOT_PATTERN.test(trimmed);
}

export function isPrefetchRequest(headers: Headers): boolean {
  const purpose = (
    headers.get("sec-purpose") ??
    headers.get("purpose") ??
    ""
  ).toLowerCase();
  return purpose.includes("prefetch") || purpose.includes("prerender");
}
