"use client";

import Card from "@components/shared/Card";
import { usePathname } from "next/navigation";
import { PageHeader } from "../../components/homestead/ui/PageHeader";
import { HOMESTEAD_MAIN } from "../../components/homestead/ui/Layout";
import { StateCard } from "../../components/homestead/ui/StateCard";
import { isHomesteadPath } from "../../lib/shell/nav";

export default function Error({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const pathname = usePathname() ?? "";
  // Homestead routes render outside the legacy light island, so they get a Homestead fallback.
  if (isHomesteadPath(pathname)) {
    return (
      <main aria-labelledby="error-title" className={HOMESTEAD_MAIN}>
        <PageHeader id="error-title" title="Something went wrong" />
        <StateCard
          message="This page couldn't load. Try again."
          action={{ label: "Try again", onClick: () => reset() }}
        />
      </main>
    );
  }
  return (
    <main className="flex flex-col items-center justify-center p-0 lg:p-8 lg:px-[3.5vw]">
      <Card title="Oops!" className="max-w-xl shadow-xl">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <h2 className="text-2xl">Something went wrong!</h2>
          <p className="max-w-md">
            An error occured while trying to load this page. It&apos;s probably
            nothng serious... You can click the button below to reload and try
            again.
          </p>
          <div className="p-1" />
          <button
            className="btn h-10 w-full rounded px-4 py-2 shadow outline-none transition-all focus:outline-none md:w-auto"
            onClick={() => reset()}
          >
            Try again
          </button>
        </div>
      </Card>
    </main>
  );
}
