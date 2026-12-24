"use client";

import dynamic from "next/dynamic";

/**
 * The mixer reads saved settings from localStorage while initializing, and uses
 * Web Audio, so it renders in the browser only. Rendering it on the server would
 * produce default settings that then mismatch the saved ones during hydration.
 * `ssr: false` is only allowed inside a Client Component, hence this wrapper.
 */
const Mixer = dynamic(() => import("./Mixer"), {
  ssr: false,
  // The name stands where the mixer will put it, so nothing moves when it arrives.
  loading: () => (
    <div className="loom">
      <header className="top">
        <h1>ringrelief</h1>
      </header>
    </div>
  ),
});

/** @param {{ credits: import("react").ReactNode, status: import("react").ReactNode }} props */
export default function ClientMixer({ credits, status }) {
  return <Mixer credits={credits} status={status} />;
}
