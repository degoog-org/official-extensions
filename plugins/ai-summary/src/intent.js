const SEARCH_ASK_RE =
  /\b(search|google|look\s+(it|that|this|them|up)\b|find\s+out|check\s+online|on\s+the\s+(web|internet))/i;

export const asksToSearch = (text) => SEARCH_ASK_RE.test(String(text ?? ""));
