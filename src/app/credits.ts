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

// ---- Methods and sources: a static page, so these are plain links (a full page load; the page has a "Back to Parallax" link)
export const METHODS_HREF = "/methods";
export const METHODS_LABEL = "Methods and sources";

/** A quiet text link, for the Credits sheet. */
export function methodsLink(): HTMLAnchorElement {
  return el("a", { class: "link-quiet", href: METHODS_HREF, text: METHODS_LABEL });
}

/** The title screen's button, the same weight as "Settings and credits". */
export function methodsButton(): HTMLAnchorElement {
  return el("a", { class: "btn btn-ghost btn-lg", href: METHODS_HREF, text: METHODS_LABEL });
}

/** What sits under the studio line in each demo's panel footer: the Support link and a small Methods link. */
export function panelFooterExtras(): HTMLElement {
  return el("span", { class: "panel-foot-extras" }, el("a", { class: "link-quiet panel-foot-link", href: METHODS_HREF, text: METHODS_LABEL }), supportSlot());
}

/** Spinning air: where the storm tracks come from (the Credits sheet's Sources list). The photographs are credited from the photo manifest. */
export const TRACK_CREDITS: readonly string[] = Object.freeze([
  "Storm tracks: Hurricane Katrina from HURDAT2, NOAA National Hurricane Center (public domain).",
  "Storm tracks: Typhoon Haiyan, Severe Tropical Cyclone Yasi and the March 2004 South Atlantic cyclone from IBTrACS v04r01, NOAA National Centers for Environmental Information (Knapp et al. 2010, doi:10.1175/2009BAMS2755.1; doi:10.25921/82ty-9e16).",
]);
