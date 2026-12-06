import sanitizeHtml from "sanitize-html";
import { Parser } from "htmlparser2";
import { validWebUrl } from "./article-fields.js";

export function sanitizeArticleContent(content, { httpsOnly = false } = {}) {
  return sanitizeHtml(content, {
    allowedTags: ["p", "h1", "h2", "h3", "strong", "em", "b", "i", "ul", "ol", "li", "a", "br"],
    allowedAttributes: { a: ["href"], ol: ["start"] },
    allowedSchemes: httpsOnly ? ["https"] : ["https", "http"],
    allowProtocolRelative: false,
    nonTextTags: ["script", "style", "textarea", "option", "template", "svg", "math", "iframe", "noscript", "xmp"],
    transformTags: {
      a: (tagName, attributes) => ({ tagName, attribs: validWebUrl(attributes.href) &&
        (!httpsOnly || new URL(attributes.href).protocol === "https:") ? { href: attributes.href } : {} }),
    },
  }).trim();
}

export function articleText(html, { preserveBlocks = false } = {}) {
  const parts = [];
  const parser = new Parser({
    ontext: text => parts.push(text),
    onclosetag: name => { if (["p", "h1", "h2", "h3", "li", "br"].includes(name)) parts.push(preserveBlocks ? "\n" : " "); },
  });
  parser.end(html);
  const text = parts.join("");
  return preserveBlocks ? text.split("\n").map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n") : text.replace(/\s+/g, " ").trim();
}
