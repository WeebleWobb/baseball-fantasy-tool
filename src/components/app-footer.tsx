import Image from "next/image";
import Link from "next/link";

const YAHOO_FANTASY_URL = "https://sports.yahoo.com/fantasy/";

// The official logo is a 293x293 canvas with the wordmark inside a
// 168.5x22.9 rect at (62.3, 135.1). Yahoo forbids altering the file, so the
// canvas is shown at a uniform scale through a window that crops the padding.
const LOGO_CANVAS = 293;
const WORDMARK = { x: 62.3, y: 135.1, width: 168.5, height: 22.9 };
const WORDMARK_HEIGHT_PX = 14;
const LOGO_SCALE = WORDMARK_HEIGHT_PX / WORDMARK.height;

function YahooFantasyLogo() {
  const canvas = LOGO_CANVAS * LOGO_SCALE;
  return (
    <span
      className="relative inline-block shrink-0 overflow-hidden"
      style={{ width: WORDMARK.width * LOGO_SCALE, height: WORDMARK_HEIGHT_PX }}
    >
      <Image
        src="/yahoo-fantasy.svg"
        alt="Yahoo Fantasy"
        width={canvas}
        height={canvas}
        unoptimized
        className="absolute max-w-none"
        style={{ left: -WORDMARK.x * LOGO_SCALE, top: -WORDMARK.y * LOGO_SCALE }}
      />
    </span>
  );
}

export function AppFooter() {
  return (
    <footer className="flex flex-col gap-3 border-t px-6 py-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <a
        href={YAHOO_FANTASY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 hover:text-foreground"
      >
        <span>Data provided by</span>
        <YahooFantasyLogo />
      </a>
      <nav className="flex gap-4">
        <Link href="/privacy" className="hover:text-foreground">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:text-foreground">
          Terms of Service
        </Link>
      </nav>
    </footer>
  );
}
