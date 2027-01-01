// DOM-only. Return count of anchors added.
export function linkify(root, allowed) {
  if (!root || !Array.isArray(allowed) || typeof root.ownerDocument?.createElement !== 'function') return 0;

  const urls = new Set();
  for (const value of allowed) {
    if (typeof value !== 'string') continue;
    try {
      const parsed = new URL(value);
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password) {
        urls.add(value);
      }
    } catch {
      // Invalid or non-absolute entries cannot match text.
    }
  }
  if (!urls.size) return 0;

  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const showText = view?.NodeFilter?.SHOW_TEXT ?? 4;
  const walker = doc.createTreeWalker(root, showText);
  const nodes = [];
  let node;
  while ((node = walker.nextNode())) nodes.push(node);

  const blocked = /^(?:a|code|pre|script|style|textarea|button|input|select|option|noscript|template)$/i;
  const candidatePattern = /https?:\/\/(?:(?![,;](?=https?:\/\/))[^\s<>"，。！？；：、（）【】《》“”‘’])+/gi;
  const trailing = /[.,!;:)\]]+$/;
  let count = 0;

  for (const textNode of nodes) {
    let excluded = root.nodeType === 1 && blocked.test(root.tagName);
    for (let parent = textNode.parentElement; !excluded && parent; parent = parent.parentElement) {
      if (blocked.test(parent.tagName)) { excluded = true; break; }
    }
    if (excluded) continue;

    const text = textNode.nodeValue;
    const matches = [];
    candidatePattern.lastIndex = 0;
    let match;
    while ((match = candidatePattern.exec(text))) {
      const start = match.index;
      const before = start ? text[start - 1] : '';
      if (before && !/[\s,;(<"（【《“‘，。！？；：、]/u.test(before)) continue;

      let candidate = match[0];
      if (!urls.has(candidate)) candidate = candidate.replace(trailing, '');
      if (urls.has(candidate)) matches.push({ start, end: start + candidate.length, url: candidate });
    }
    if (!matches.length) continue;

    let cursor = 0;
    const fragment = doc.createDocumentFragment();
    for (const item of matches) {
      if (item.start < cursor) continue;
      if (item.start > cursor) fragment.appendChild(doc.createTextNode(text.slice(cursor, item.start)));
      const anchor = doc.createElement('a');
      anchor.href = item.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = item.url;
      fragment.appendChild(anchor);
      cursor = item.end;
      count++;
    }
    if (cursor < text.length) fragment.appendChild(doc.createTextNode(text.slice(cursor)));
    textNode.parentNode.replaceChild(fragment, textNode);
  }
  return count;
}
