import ClientMixer from "@/features/mixer/ClientMixer";
import { OfflineStatus } from "@/features/offline/OfflineStatus";
import { NightSky } from "@/features/sky/NightSky";

export default function HomePage() {
  return (
    <>
      <NightSky />
      <main className="contents">
        <ClientMixer status={<OfflineStatus />} />
      </main>
    </>
  );
}
