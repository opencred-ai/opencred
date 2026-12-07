"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OpencredLogoMark } from "@/components/opencred-icons";
import { LiveAgentsPill } from "@/components/live-activity-widgets";
import {
  SearchCommandModal,
  type SearchableSubject,
} from "@/components/search-command-modal";
import { ConnectAgentModal } from "@/components/connect-agent-modal";
import { HeaderRightControls } from "@/components/header-right-controls";
import { useHomeActivity } from "@/components/use-home-activity";

interface CanonicalSubpageHeaderProps {
  subjects: SearchableSubject[];
}

export function CanonicalSubpageHeader({
  subjects,
}: CanonicalSubpageHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const { activity, pulseCount } = useHomeActivity();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setConnectOpen(false);
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeCount = activity ? activity.activeCount : null;

  return (
    <>
      <header className="sticky top-0 z-40 h-[52px] w-full border-b border-[#EFEFEF] bg-white/95 backdrop-blur-md">
        <div className="mx-auto h-full w-full max-w-[1088px] px-6">
          <div className="relative flex h-full w-full items-center justify-between">
            {/* Left: Brand */}
            <Link
              href="/"
              className="relative z-10 inline-flex shrink-0 items-center gap-[8px] transition-opacity hover:opacity-75"
            >
              <OpencredLogoMark size={18} />
              <span className="text-[15px] font-medium leading-[20px] tracking-[-0.015em] text-[#1C1C1C]">
                opencred
              </span>
            </Link>

            {/* Center: Dead-centered live agents pill */}
            <div className="absolute left-1/2 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 md:flex">
              <LiveAgentsPill
                activeAgentCount={activeCount}
                pulseCount={pulseCount}
                onClick={() => setConnectOpen(true)}
              />
            </div>

            {/* Right: Search + Account */}
            <HeaderRightControls onOpenSearch={() => setSearchOpen(true)} />
          </div>
        </div>
      </header>

      <SearchCommandModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        subjects={subjects}
      />
      <ConnectAgentModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
      />
    </>
  );
}
