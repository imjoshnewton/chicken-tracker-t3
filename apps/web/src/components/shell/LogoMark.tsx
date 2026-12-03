import { ChickenMark } from "./ChickenMark";

const TILE = {
  40: { tile: "size-[40px] rounded-xl", width: 22, height: 29 },
  32: { tile: "size-[32px] rounded-[10px]", width: 18, height: 23 },
} as const;

/** The chicken mark on the hero tile. Decorative: the wrapping link carries the name. */
export function LogoMark({ size }: { size: 32 | 40 }) {
  const t = TILE[size];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-hs-hero text-hs-hero-text ${t.tile}`}
    >
      <ChickenMark width={t.width} height={t.height} />
    </span>
  );
}
