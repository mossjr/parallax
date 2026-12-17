import { el } from "../ui/dom";

// Who made this, and the place for a "Support the project" link. One home for the words, so the title screen and the credits cannot drift.

export const PROJECT_CREDIT = "A project by Kyle Davis";
export const STUDIO_CREDIT = "A Serious Goose Media app";

/**
 * Kyle's "Support the project" link. Null until he confirms a platform: the link then stays out of sight and the footer looks exactly as
 * it does without it. To switch it on, put the address here (https only; anything else is ignored).
 */
export const SUPPORT_URL: string | null = null;
export const SUPPORT_LABEL = "Support the project";

/** The address if it can be used as a link (https), otherwise null. */
export function supportHref(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** The "Support the project" slot: always in the page, hidden (and with no address) until SUPPORT_URL is set. */
export function supportSlot(url: string | null = SUPPORT_URL): HTMLAnchorElement {
  const href = supportHref(url);
  const a = el("a", { class: "support-link link-quiet", id: "support-link", text: SUPPORT_LABEL });
  if (href) {
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  } else a.hidden = true;
  return a;
}

/** The two credit lines, project first, as used on the title screen. */
export function creditStack(): HTMLElement {
  return el("div", { class: "credit-stack" }, el("p", { class: "studio-credit project-credit", text: PROJECT_CREDIT }), el("p", { class: "studio-credit", text: STUDIO_CREDIT }));
}
