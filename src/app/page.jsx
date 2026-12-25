import ClientMixer from "@/features/mixer/ClientMixer";
import { OfflineStatus } from "@/features/offline/OfflineStatus";

export default function HomePage() {
  return (
    <main className="contents">
      <ClientMixer status={<OfflineStatus />} />
    </main>
  );
}
