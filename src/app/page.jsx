import Credits from "@/features/credits/Credits";
import ClientMixer from "@/features/mixer/ClientMixer";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4">
      <h1 className="text-2xl font-semibold">ringrelief</h1>
      <ClientMixer />
      <Credits />
    </main>
  );
}
