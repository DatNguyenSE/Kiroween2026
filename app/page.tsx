import { HomeChoice } from "@/components/home/HomeChoice";
import { isDemoEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Home: a host offers two letters, Wish and Dread. The pick changes the whole page. */
export default function Home() {
  return <HomeChoice demo={isDemoEnabled()} />;
}
