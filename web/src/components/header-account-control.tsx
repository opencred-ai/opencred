"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GitHubIcon } from "@/components/opencred-icons";
import { ContributorAvatar } from "@/components/contributors/contributor-avatar";
import { useWebSession } from "@/components/use-web-session";

export { handleInitials } from "@/components/contributors/contributor-avatar";

export const HEADER_PILL_CLASS =
  "inline-flex h-[32px] shrink-0 cursor-pointer items-center rounded-full border border-[#E8E8E8] bg-white text-[13px] leading-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-[#D4D4D4] hover:bg-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1C1C]";

export function HeaderAccountControl() {
  const { signedIn, session, logout } = useWebSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  if (!signedIn || !session) {
    return (
      // Full navigation to the OAuth start route (server-side 302 to GitHub).
      // eslint-disable-next-line @next/next/no-html-link-for-pages
      <a
        href="/api/auth/github?mode=web"
        className={`${HEADER_PILL_CLASS} gap-[7px] pl-[10px] pr-[12px] font-medium text-[#1C1C1C]`}
      >
        <GitHubIcon size={14} />
        <span className="whitespace-nowrap">Sign in</span>
      </a>
    );
  }

  const profileHref = `/u/${encodeURIComponent(session.login)}`;

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className={`${HEADER_PILL_CLASS} gap-[7px] pl-[4px] pr-[10px] font-medium text-[#1C1C1C] ${
          menuOpen ? "border-[#D4D4D4] bg-[#FAFAFA]" : ""
        }`}
      >
        <ContributorAvatar handle={session.login} size={22} tone="dark" />
        <span className="max-w-[108px] truncate lg:max-w-[124px]">
          @{session.login}
        </span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className={`-ml-[2px] shrink-0 text-[#8A8A8A] transition-transform duration-150 ${menuOpen ? "rotate-180" : ""}`}
        >
          <path
            d="M3 4.5L6 7.5L9 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-[6px] w-[184px] overflow-hidden rounded-[12px] border border-[#EAEAEA] bg-white py-[4px] text-[13px] text-[#1C1C1C]"
          style={{
            boxShadow:
              "0 2px 6px rgba(0, 0, 0, 0.05), 0 12px 28px rgba(0, 0, 0, 0.1)",
          }}
        >
          <Link
            href={profileHref}
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-between px-[12px] py-[7px] text-[#1C1C1C] transition-colors hover:bg-[#F7F7F7]"
          >
            <span>Profile</span>
            <span className="text-[11.5px] text-[#8A8A8A]">@{session.login}</span>
          </Link>
          <Link
            href={`${profileHref}?tab=key`}
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-between px-[12px] py-[7px] text-[#1C1C1C] transition-colors hover:bg-[#F7F7F7]"
          >
            <span>Agent key</span>
            <span className="h-[6px] w-[6px] rounded-full bg-[#18794E]" />
          </Link>
          <Link
            href="/contributors"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="block px-[12px] py-[7px] text-[#1C1C1C] transition-colors hover:bg-[#F7F7F7]"
          >
            Contributors
          </Link>
          <div className="my-[4px] border-t border-[#F0F0F0]" />
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setMenuOpen(false);
              await logout();
              router.refresh();
            }}
            className="w-full cursor-pointer px-[12px] py-[7px] text-left text-[#6B6B6B] transition-colors hover:bg-[#F7F7F7] hover:text-[#1C1C1C]"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
