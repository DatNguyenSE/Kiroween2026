import { LandingStage } from "@/components/backdrop/LandingStage";
import { isDemoEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function Home() {
  return <LandingStage demo={isDemoEnabled()} />;
}
