import Credits from "@/features/credits/Credits";
import ClientMixer from "@/features/mixer/ClientMixer";
import { OfflineStatus } from "@/features/offline/OfflineStatus";
import { NightSky } from "@/features/sky/NightSky";

export default function HomePage() {
  return (
    <>
      <NightSky />
      {/* Credits stay a Server Component: they are rendered here and handed in as a prop. */}
      <main className="contents">
        <ClientMixer credits={<Credits />} status={<OfflineStatus />} />
      </main>
    </>
  );
}
