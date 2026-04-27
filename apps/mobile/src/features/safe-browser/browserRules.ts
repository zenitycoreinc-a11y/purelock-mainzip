import {
  buildSafeSearchUrl,
  isDomainBlocked,
  isKeywordBlocked,
  sanitizeSearchQuery,
} from "@/services/filter";

interface BrowserRuleOptions {
  dnsBlocking: boolean;
  keywordFiltering: boolean;
  safeBrowser: boolean;
  protectionActive: boolean;
}

export type BrowserDecision =
  | { kind: "idle" }
  | { kind: "disabled"; reason: string }
  | {
      kind: "blocked";
      eventType: "website" | "search";
      item: string;
      title: string;
      reason: string;
    }
  | {
      kind: "allowed";
      isSearch: boolean;
      url: string;
      title: string;
      inputLabel: string;
    };

export const SAFE_BROWSER_DISABLED_REASON =
  "Safe Browser is turned off in Settings.";

function buildSearchUrl(query: string, safeMode: boolean): string {
  const sanitized = sanitizeSearchQuery(query);
  const params = new URLSearchParams({ q: sanitized });

  if (safeMode) {
    params.set("safe", "active");
    params.set("ssui", "on");
  }

  return `https://www.google.com/search?${params.toString()}`;
}

export function evaluateBrowserInput(
  input: string,
  options: BrowserRuleOptions,
): BrowserDecision {
  const trimmedInput = input.trim();

  if (!trimmedInput) {
    return { kind: "idle" };
  }

  if (!options.safeBrowser) {
    return {
      kind: "disabled",
      reason: SAFE_BROWSER_DISABLED_REASON,
    };
  }

  let url = trimmedInput;
  const isSearch =
    !url.match(/^https?:\/\//) && (!url.includes(".") || url.includes(" "));

  if (isSearch) {
    const keywordResult = isKeywordBlocked(trimmedInput);

    if (
      options.protectionActive &&
      options.keywordFiltering &&
      keywordResult.blocked
    ) {
      return {
        kind: "blocked",
        eventType: "search",
        item: trimmedInput,
        title: "Search Blocked",
        reason: `"${keywordResult.matchedKeyword}" is a restricted search term.`,
      };
    }

    const searchUrl = options.protectionActive
      ? buildSafeSearchUrl(trimmedInput)
      : buildSearchUrl(trimmedInput, false);

    return {
      kind: "allowed",
      isSearch: true,
      url: searchUrl,
      title: `Search: ${trimmedInput}`,
      inputLabel: trimmedInput,
    };
  }

  if (!url.startsWith("http")) {
    url = `https://${url}`;
  }

  const domain = url.replace(/^https?:\/\//, "").split("/")[0] ?? "";

  if (
    options.protectionActive &&
    options.dnsBlocking &&
    isDomainBlocked(domain)
  ) {
    return {
      kind: "blocked",
      eventType: "website",
      item: domain,
      title: "Site Blocked",
      reason: `${domain} is on the blocked domain list.`,
    };
  }

  return {
    kind: "allowed",
    isSearch: false,
    url,
    title: url.replace(/^https?:\/\//, ""),
    inputLabel: trimmedInput,
  };
}
