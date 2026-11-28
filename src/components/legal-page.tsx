import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

interface LegalPageProps {
  html: string;
}

export function LegalPage({ html }: LegalPageProps) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
        &larr; Back to {APP_NAME}
      </Link>
      {/* html comes from the repo's own /legal Markdown, rendered at build time */}
      <article
        className={[
          "mt-6 text-sm leading-6",
          "[&_h1]:text-3xl [&_h1]:font-semibold",
          "[&_h1+p]:mt-2 [&_h1+p]:text-muted-foreground",
          "[&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold",
          "[&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6",
          "[&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-semibold",
        ].join(" ")}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </main>
  );
}
