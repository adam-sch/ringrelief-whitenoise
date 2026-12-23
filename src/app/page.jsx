import { MoonLogo } from "@/features/brand/MoonLogo";
import Credits from "@/features/credits/Credits";
import ClientMixer from "@/features/mixer/ClientMixer";
import { OfflineStatus } from "@/features/offline/OfflineStatus";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4">
      <header className="flex items-center gap-3">
        <div className="opacity-60">
          <MoonLogo size={40} />
        </div>
        <h1 className="text-2xl tracking-wide">ringrelief</h1>
        <OfflineStatus />
      </header>
      <ClientMixer />
      <Credits />
    </main>
  );
}
