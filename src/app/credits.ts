import { el } from "../ui/dom";
import { icon } from "../ui/icons";

// Who made this, and the place for a "Support the project" link. One home for the words, so the title screen and the credits cannot drift.

export const PROJECT_CREDIT = "A project by Kyle Davis";
export const STUDIO_CREDIT = "A Serious Goose Media app";

/**
 * Kyle's "Support the project" link (his Ko-fi page). A plain link: Ko-fi's own widget script is not used, because it loads third-party
 * code and fonts and writes into the page, which our CSP and the no-third-party-on-load rule forbid. Nothing from Ko-fi loads until it is clicked.
 * Set to null to hide the link everywhere (https only; anything else is ignored).
 */
export const SUPPORT_URL: string | null = "https://ko-fi.com/P7N42CKKVI";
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

/** The "Support the project" link: a small quiet pill with our own heart icon. Hidden, with no address, if SUPPORT_URL is not set. */
export function supportSlot(url: string | null = SUPPORT_URL): HTMLAnchorElement {
  const href = supportHref(url);
  const a = el("a", { class: "support-link", "aria-label": `${SUPPORT_LABEL} (opens Ko-fi in a new tab)` }, icon("heart", 16), el("span", { text: SUPPORT_LABEL }));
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

/** The Methods & sources page (public/methods.html, a static page). One home for the words and the address, so the links cannot drift. */
export const METHODS_LABEL = "Methods & sources";
export const METHODS_HREF = "/methods";

/**
 * A link to the Methods page. On the title screen it opens in the same tab; from inside a demo, the Settings sheet and the Credits sheet it opens in a
 * new tab, so the view the person was looking at is not lost.
 */
export function methodsLink(opts: { newTab?: boolean; class?: string } = {}): HTMLAnchorElement {
  const a = el("a", { class: opts.class ?? "link-quiet", href: METHODS_HREF, text: METHODS_LABEL });
  if (opts.newTab) {
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("aria-label", `${METHODS_LABEL} (opens in a new tab)`);
  }
  return a;
}
