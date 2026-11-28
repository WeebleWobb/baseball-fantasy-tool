import { readFileSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";

// The privacy policy and terms live as Markdown in /legal so they read well on
// GitHub and diff cleanly; the app renders the same files at build time.
export type LegalDoc = "privacy-policy" | "terms-of-service";

const APP_ROUTES: Record<LegalDoc, string> = {
  "privacy-policy": "/privacy",
  "terms-of-service": "/terms",
};

export function readLegalDoc(doc: LegalDoc): string {
  return readFileSync(path.join(process.cwd(), "legal", `${doc}.md`), "utf8");
}

export function renderLegalDoc(doc: LegalDoc): string {
  // Cross-links are relative .md paths so they work on GitHub; in the app they
  // point at the page routes instead.
  const markdown = (Object.keys(APP_ROUTES) as LegalDoc[]).reduce(
    (text, target) => text.replaceAll(`](${target}.md)`, `](${APP_ROUTES[target]})`),
    readLegalDoc(doc)
  );
  return marked.parse(markdown, { async: false });
}
