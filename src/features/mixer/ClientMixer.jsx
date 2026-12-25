"use client";

import dynamic from "next/dynamic";
import { Head } from "./Head";

/**
 * The mixer reads saved settings from localStorage while initializing, and uses
 * Web Audio, so it renders in the browser only. Rendering it on the server would
 * produce default settings that then mismatch the saved ones during hydration.
 * `ssr: false` is only allowed inside a Client Component, hence this wrapper.
 */
const Mixer = dynamic(() => import("./Mixer"), {
  ssr: false,
  // The logo and the name stand where the mixer will put them, so nothing moves when it arrives.
  loading: () => (
    <div className="mixer">
      <div className="stage">
        <div className="scroller">
          <Head />
        </div>
      </div>
    </div>
  ),
});

/** @param {{ status: import("react").ReactNode }} props */
export default function ClientMixer({ status }) {
  return <Mixer status={status} />;
}
