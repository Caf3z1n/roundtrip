import { Screen } from "@/components/Screen";
import { JUP } from "@/lib/shared";
export const dynamic = "force-dynamic";
export default function Home() {
  return <Screen mint={JUP} amount={200} />;
}
