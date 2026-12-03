import { HOMESTEAD_MAIN } from "../../../../../components/homestead/ui/Layout";
import { StateCard } from "../../../../../components/homestead/ui/StateCard";

export default function Loading() {
  return (
    <div className={HOMESTEAD_MAIN}>
      <StateCard busy message="Loading summary…" />
    </div>
  );
}
