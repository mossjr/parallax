// Tiny DOM builder. Text only ever goes in through textContent, so a hostile place name or credit cannot become markup.

type Attrs = Record<string, string | number | boolean | undefined | ((e: Event) => void)>;
type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === "class") node.className = String(v);
    else if (k === "text") node.textContent = String(v);
    else if (v === true) node.setAttribute(k, "");
    else node.setAttribute(k, String(v));
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

export const clear = (node: Node): void => {
  while (node.firstChild) node.removeChild(node.firstChild);
};

let uid = 0;
export const nextId = (prefix: string): string => `${prefix}-${++uid}`;

/** Links from data (photo credits) must be https and open safely. Anything else is shown as plain text by the caller. */
export function safeLink(href: string, text: string, className = ""): HTMLElement {
  let ok = false;
  try {
    ok = new URL(href).protocol === "https:";
  } catch {
    ok = false;
  }
  if (!ok) return el("span", { class: className, text });
  return el("a", { class: className, href, target: "_blank", rel: "noopener noreferrer", text });
}
