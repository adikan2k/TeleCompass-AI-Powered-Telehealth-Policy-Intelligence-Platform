"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/changes", label: "What changed" },
  { href: "/findings", label: "Findings" },
  { href: "/company", label: "Company" },
  { href: "/evals", label: "Evals" },
  { href: "/#how", label: "How it works" },
] as const;

// The page links. The current page is marked in words for screen readers (aria-current) and
// by a heavier ink rule underneath, never by colour alone. On a phone the five links sit under
// the name and may take two rows, so none is hidden and no link breaks inside.
//
// The page is read from the URL at request time, so the layout renders this inside <Suspense>
// with <NavLinks path="" /> as the fallback: the same links, none marked, until the URL is known.
export function SiteNav() {
  return <NavLinks path={usePathname()} />;
}

export function NavLinks({ path }: { path: string }) {
  return (
    <nav aria-label="Pages" className="-mx-1 sm:mx-0">
      <ul className="flex flex-wrap items-center gap-x-0.5 text-[14px] font-medium sm:flex-nowrap sm:gap-1">
        {LINKS.map((link) => {
          const current =
            path !== "" &&
            !link.href.includes("#") &&
            path.startsWith(link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`relative inline-flex min-h-11 items-center px-2 whitespace-nowrap transition-colors duration-150 after:absolute after:inset-x-2 after:bottom-2 after:h-0.5 after:origin-left after:bg-ink after:transition-transform after:duration-200 after:ease-[var(--ease-out)] motion-reduce:after:transition-none ${current ? "text-ink after:scale-x-100" : "text-ink-soft after:scale-x-0 hover:text-ink hover:after:scale-x-100"}`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
