"use client";

import { usePathname } from "next/navigation";
import Loader from "../../components/shared/Loader";
import { StateCard } from "../../components/homestead/ui/StateCard";
import { isHomesteadPath } from "../../lib/shell/nav";

export default function Loading() {
  const pathname = usePathname() ?? "";
  // Homestead routes render outside the legacy light island, so they get a Homestead fallback.
  if (isHomesteadPath(pathname)) {
    return (
      <div className="flex min-w-0 flex-col gap-5 px-4 pt-5 wide:px-0 wide:pt-0">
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
