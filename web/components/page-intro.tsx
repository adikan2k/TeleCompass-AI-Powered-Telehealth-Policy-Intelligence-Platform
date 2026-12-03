import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

/**
 * A headline whose words rise, one after another, from behind their own line. The words stay
 * plain text with ordinary spaces between them, so the heading reads and wraps as before; with
 * reduced motion the class does nothing.
 */
export function RisingWords({ text }: { text: string }) {
  const words = text.split(" ");
  return words.map((word, index) => (
    <span key={index}>
      <span className="tc-word" style={{ "--i": index } as CSSProperties}>
        {word}
      </span>
      {index < words.length - 1 ? " " : null}
    </span>
  ));
}

/** Steps a following block in after the headline (--i orders several). */
export const after = (index: number) => ({ className: "tc-after", style: { "--i": index } as CSSProperties });

// The top of every page: one headline, one paragraph, and an optional line of record (the date
// and the file the page is read from). One scale for every page, so they read as one site.
export function PageIntro({
  title,
  children,
  meta,
  wide = false,
}: {
  title: string;
  children?: ReactNode;
  meta?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="max-w-[62rem] space-y-4">
      <h1
        className={`${wide ? "max-w-[22ch]" : "max-w-[20ch]"} text-[40px] leading-[1.02] font-medium tracking-[-0.035em] sm:text-[56px]`}
      >
        <RisingWords text={title} />
      </h1>
      {children ? (
        <p className={`max-w-[62ch] text-[17px] leading-[1.6] text-ink-soft ${after(0).className}`} style={after(0).style}>
          {children}
        </p>
      ) : null}
      {meta ? (
        <p
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 font-mono text-[13px] text-ink-soft ${after(1).className}`}
          style={after(1).style}
        >
          {meta}
        </p>
      ) : null}
    </div>
  );
}

/** A separator dot for a line of record. */
export function Dot() {
  return <span aria-hidden="true" className="inline-block size-1.5 rotate-45 bg-rule-strong" />;
}

/** The link at the foot of a results page to its sister page, with the notice beside it. */
export function NextPage({ href, children }: { href: string; children: ReactNode }) {
  return (
    <nav
      aria-label="Next page"
      className="tc-reveal flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule pt-6 text-[14px] text-ink-soft"
    >
      <Link
        className="group inline-flex min-h-11 items-center gap-2 text-[17px] font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-ink"
        href={href}
      >
        {children}
        <svg
          viewBox="0 0 20 20"
          className="tc-nudge size-4"
          aria-hidden="true"
        >
          <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </Link>
      <p>Not legal advice.</p>
    </nav>
  );
}
