"use client";

import { usePathname } from "next/navigation";
import Loader from "../../components/shared/Loader";
import { HOMESTEAD_MAIN } from "../../components/homestead/ui/Layout";
import { StateCard } from "../../components/homestead/ui/StateCard";
import { isHomesteadPath } from "../../lib/shell/nav";

export default function Loading() {
  const pathname = usePathname() ?? "";
  // Homestead routes render outside the legacy light island, so they get a Homestead fallback.
  if (isHomesteadPath(pathname)) {
    return (
      <div className={HOMESTEAD_MAIN}>
        <StateCard busy message="Loading…" />
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-[75vh] items-center justify-center overflow-y-auto">
      <Loader show={true} />
      {/* <div className="h-32 w-32 animate-spin rounded-full border-t-2 border-b-2 border-gray-900"></div> */}
    </div>
  );
}
