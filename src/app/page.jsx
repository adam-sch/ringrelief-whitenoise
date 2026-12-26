import ClientMixer from "@/features/mixer/ClientMixer";
import { OfflineCopy } from "@/features/offline/OfflineCopy";

export default function HomePage() {
  return (
    <main className="contents">
      <ClientMixer />
      <OfflineCopy />
    </main>
  );
}
