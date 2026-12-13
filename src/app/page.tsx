import { HomeClient } from "@/components/HomeClient";
import { shareEnabled } from "@/lib/share";

export default function Home() {
  // Share links need a KV store (Upstash); hide the button without one.
  return <HomeClient shareEnabled={shareEnabled()} />;
}
