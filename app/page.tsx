import { Landing } from "@/components/landing/Landing";
import { isDemoEnabled } from "@/lib/config";
export const dynamic = "force-dynamic";
/** Home: an ordinary card maker with one spider in the corner (Requirement 30). */
export default function Home() {
  return <Landing demo={isDemoEnabled()} />;
}
