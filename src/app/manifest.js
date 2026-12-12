/**
 * Web app manifest, served by Next.js at /manifest.webmanifest. Lets Android
 * Chrome install the mixer to the home screen and open it without browser chrome.
 * @returns {import("next").MetadataRoute.Manifest}
 */
export default function manifest() {
  return {
    name: "ringrelief",
    short_name: "ringrelief",
    description: "Tinnitus sound mixer",
    start_url: "/",
    display: "standalone",
    background_color: "#161c18",
    theme_color: "#161c18",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
