"use client";

import { SearchIcon } from "@/components/opencred-icons";
import {
  HEADER_PILL_CLASS,
  HeaderAccountControl,
} from "@/components/header-account-control";

export function HeaderRightControls({
  onOpenSearch,
}: {
  onOpenSearch: () => void;
}) {
  return (
    <div className="relative z-10 flex shrink-0 items-center gap-[8px]">
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search opencred (Command K)"
        className={`${HEADER_PILL_CLASS} gap-[7px] pl-[11px] pr-[11px] font-normal text-[#6B6B6B] hover:text-[#4A4A4A] lg:pr-[4px]`}
      >
        <SearchIcon size={13} />
        <span className="whitespace-nowrap">Search</span>
        <kbd className="ml-[3px] hidden h-[22px] shrink-0 items-center justify-center rounded-full bg-[#F5F5F5] px-[7px] font-sans text-[11.5px] font-medium leading-none text-[#737373] lg:inline-flex">
          ⌘K
        </kbd>
      </button>

      <HeaderAccountControl />
    </div>
  );
}
