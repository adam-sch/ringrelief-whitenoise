"use client";

import dynamic from "next/dynamic";

/**
 * The mixer reads saved settings from localStorage while initializing, and uses
 * Web Audio, so it renders in the browser only. Rendering it on the server would
 * produce default settings that then mismatch the saved ones during hydration.
 * `ssr: false` is only allowed inside a Client Component, hence this wrapper.
 */
const Mixer = dynamic(() => import("./Mixer"), { ssr: false });

export default function ClientMixer() {
  return <Mixer />;
}
