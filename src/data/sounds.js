/**
 * The sounds the mixer offers. Labels are factual names only: a recording's label is a
 * short form of its uploader's own title, and its `credit` keeps the full title.
 *
 * Recordings are prepared loops (ADR 0003) in `public/sounds/`.
 *
 * @typedef {{ id: string, label: string, category: SoundCategory, kind: "noise", color: import("@/lib/audio/sources/types").NoiseColor }} NoiseSound
 * @typedef {{ id: string, label: string, category: SoundCategory, kind: "tone" }} ToneSound
 *
 * A recording's `credit` names its source and license; the app lists every credit.
 * @typedef {{ title: string, author: string, url: string, license: "CC0-1.0" | "CC-BY-3.0" | "CC-BY-4.0" }} Credit
 * @typedef {{ id: string, label: string, category: SoundCategory, kind: "recording", url: string, credit: Credit }} RecordingSound
 *
 * @typedef {NoiseSound | ToneSound | RecordingSound} Sound
 * @typedef {"noise" | "tone" | "rain" | "crickets" | "water" | "fan"} SoundCategory
 */

/** Display order and headings of the categories. */
export const CATEGORIES = Object.freeze([
  { id: "noise", label: "Noise" },
  { id: "tone", label: "Tone" },
  { id: "rain", label: "Rain" },
  { id: "crickets", label: "Crickets and night insects" },
  { id: "water", label: "Water" },
  { id: "fan", label: "Fans and hum" },
]);

/** @type {readonly Sound[]} */
export const SOUNDS = Object.freeze([
  { id: "white-noise", label: "White noise", category: "noise", kind: "noise", color: "white" },
  { id: "pink-noise", label: "Pink noise", category: "noise", kind: "noise", color: "pink" },
  { id: "brown-noise", label: "Brown noise", category: "noise", kind: "noise", color: "brown" },
  { id: "tone", label: "Pure tone", category: "tone", kind: "tone" },

  {
    id: "rain-forest-brazil",
    label: "Light rain in a forest (Brazil)",
    category: "rain",
    kind: "recording",
    url: "/sounds/rain-forest-brazil.ogg",
    credit: {
      title: "Light rain in the forest (Brazil)",
      author: "felix.blume",
      url: "https://freesound.org/people/felix.blume/sounds/585845/",
      license: "CC0-1.0",
    },
  },
  {
    id: "rain-banana-trees",
    label: "Light rain on banana trees",
    category: "rain",
    kind: "recording",
    url: "/sounds/rain-banana-trees.ogg",
    credit: {
      title: "Light rain in a field of bananas trees",
      author: "felix.blume",
      url: "https://freesound.org/people/felix.blume/sounds/512334/",
      license: "CC0-1.0",
    },
  },
  {
    id: "rain-forest-drops",
    label: "Rain drops in a forest at night",
    category: "rain",
    kind: "recording",
    url: "/sounds/rain-forest-drops.ogg",
    credit: {
      title: "forest drop rain",
      author: "bruno.auzet",
      url: "https://freesound.org/people/bruno.auzet/sounds/670303/",
      license: "CC0-1.0",
    },
  },
  {
    id: "rain-terrace-roof",
    label: "Medium rain on a terrace roof",
    category: "rain",
    kind: "recording",
    url: "/sounds/rain-terrace-roof.ogg",
    credit: {
      title: "rain medium on terrasse roof",
      author: "kyles",
      url: "https://freesound.org/people/kyles/sounds/450360/",
      license: "CC0-1.0",
    },
  },
  {
    id: "rain-skylight",
    label: "Rain on a skylight",
    category: "rain",
    kind: "recording",
    url: "/sounds/rain-skylight.ogg",
    credit: {
      title: "Rain On Skylight",
      author: "Benboncan",
      url: "https://freesound.org/people/Benboncan/sounds/137292/",
      license: "CC-BY-4.0",
    },
  },
  {
    id: "rain-spring-city",
    label: "Steady spring rain in a city",
    category: "rain",
    kind: "recording",
    url: "/sounds/rain-spring-city.ogg",
    credit: {
      title: "gentle steady spring rain city",
      author: "Garuda1982",
      url: "https://freesound.org/people/Garuda1982/sounds/852917/",
      license: "CC0-1.0",
    },
  },
  {
    id: "crickets-night-woods",
    label: "Crickets and katydids in night woods",
    category: "crickets",
    kind: "recording",
    url: "/sounds/crickets-night-woods.ogg",
    credit: {
      title: "Night Woods",
      author: "widgetstudios",
      url: "https://freesound.org/people/widgetstudios/sounds/532301/",
      license: "CC0-1.0",
    },
  },
  {
    id: "crickets-night-forest",
    label: "Night forest from a back yard",
    category: "crickets",
    kind: "recording",
    url: "/sounds/crickets-night-forest.ogg",
    credit: {
      title: "NC Night Forest",
      author: "Lasdimot",
      url: "https://freesound.org/people/Lasdimot/sounds/405515/",
      license: "CC-BY-4.0",
    },
  },
  {
    id: "crickets-cuetzalan",
    label: "Night in nature (Cuetzalan, Mexico)",
    category: "crickets",
    kind: "recording",
    url: "/sounds/crickets-cuetzalan.ogg",
    credit: {
      title: "Night in nature",
      author: "quetzalcontla",
      url: "https://freesound.org/people/quetzalcontla/sounds/336602/",
      license: "CC-BY-4.0",
    },
  },
  {
    id: "crickets-georgia",
    label: "Summer night in Georgia",
    category: "crickets",
    kind: "recording",
    url: "/sounds/crickets-georgia.ogg",
    credit: {
      title: "Summer night in Georgia",
      author: "jymdavis",
      url: "https://freesound.org/people/jymdavis/sounds/197328/",
      license: "CC0-1.0",
    },
  },
  {
    id: "crickets-thailand",
    label: "Heavy crickets, jungle night (Thailand)",
    category: "crickets",
    kind: "recording",
    url: "/sounds/crickets-thailand.ogg",
    credit: {
      title: "Thailand jungle night heavy crickets1",
      author: "kyles",
      url: "https://freesound.org/people/kyles/sounds/177687/",
      license: "CC0-1.0",
    },
  },
  {
    id: "crickets-rural-summer",
    label: "Rural summer night",
    category: "crickets",
    kind: "recording",
    url: "/sounds/crickets-rural-summer.ogg",
    credit: {
      title: "AMB_Rural_Summer_Night",
      author: "AnthonyRamirez",
      url: "https://freesound.org/people/AnthonyRamirez/sounds/425425/",
      license: "CC0-1.0",
    },
  },
  {
    id: "water-waterfall-river",
    label: "Small waterfall river (Brazil)",
    category: "water",
    kind: "recording",
    url: "/sounds/water-waterfall-river.ogg",
    credit: {
      title: "Brazilian_Waterfall_River",
      author: "SuperStudioBR",
      url: "https://freesound.org/people/SuperStudioBR/sounds/669180/",
      license: "CC-BY-4.0",
    },
  },
  {
    id: "water-winter-river",
    label: "River on a winter night",
    category: "water",
    kind: "recording",
    url: "/sounds/water-winter-river.ogg",
    credit: {
      title: "winter river night",
      author: "reneepoisson",
      url: "https://freesound.org/people/reneepoisson/sounds/611207/",
      license: "CC-BY-4.0",
    },
  },
  {
    id: "water-small-river",
    label: "Small river in summer",
    category: "water",
    kind: "recording",
    url: "/sounds/water-small-river.ogg",
    credit: {
      title: "river1",
      author: "Andy_Gardner",
      url: "https://freesound.org/people/Andy_Gardner/sounds/124733/",
      license: "CC0-1.0",
    },
  },
  {
    id: "water-praia-grande",
    label: "Beach waves, Praia Grande",
    category: "water",
    kind: "recording",
    url: "/sounds/water-praia-grande.ogg",
    credit: {
      title: "Beach Waves, Praia Grande",
      author: "Bruno_Garcez",
      url: "https://freesound.org/people/Bruno_Garcez/sounds/243670/",
      license: "CC0-1.0",
    },
  },
  {
    id: "water-big-waves",
    label: "Big waves hitting land",
    category: "water",
    kind: "recording",
    url: "/sounds/water-big-waves.ogg",
    credit: {
      title: "Big waves hit land",
      author: "straget",
      url: "https://freesound.org/people/straget/sounds/412308/",
      license: "CC0-1.0",
    },
  },
  {
    id: "water-calm-seawash",
    label: "Calm seawash",
    category: "water",
    kind: "recording",
    url: "/sounds/water-calm-seawash.ogg",
    credit: {
      title: "Seawash (calm)",
      author: "craiggroshek",
      url: "https://freesound.org/people/craiggroshek/sounds/176617/",
      license: "CC0-1.0",
    },
  },
  {
    id: "fan-bathroom",
    label: "Bathroom fan",
    category: "fan",
    kind: "recording",
    url: "/sounds/fan-bathroom.ogg",
    credit: {
      title: "Roaring Bathroom Fan",
      author: "Hitrison",
      url: "https://freesound.org/people/Hitrison/sounds/151245/",
      license: "CC0-1.0",
    },
  },
  {
    id: "fan-airplane-beijing-moscow",
    label: "Airplane cabin, Beijing to Moscow",
    category: "fan",
    kind: "recording",
    url: "/sounds/fan-airplane-beijing-moscow.ogg",
    credit: {
      title: "Airplane From Beijing to Moscow",
      author: "triadtravelogues",
      url: "https://freesound.org/people/triadtravelogues/sounds/412003/",
      license: "CC0-1.0",
    },
  },
  {
    id: "fan-airplane-a330",
    label: "Airplane cabin, Airbus A330-300",
    category: "fan",
    kind: "recording",
    url: "/sounds/fan-airplane-a330.ogg",
    credit: {
      title: "Airplane cabin ambience / atmosphere Airbus A330-300",
      author: "FillSoko",
      url: "https://freesound.org/people/FillSoko/sounds/456092/",
      license: "CC0-1.0",
    },
  },
  {
    id: "fan-dorm-ac",
    label: "Dorm room with air conditioning",
    category: "fan",
    kind: "recording",
    url: "/sounds/fan-dorm-ac.ogg",
    credit: {
      title: "Dorm Room w/ AC Running",
      author: "SeanMPorio",
      url: "https://freesound.org/people/SeanMPorio/sounds/441840/",
      license: "CC0-1.0",
    },
  },
  {
    id: "fan-window-ac",
    label: "Window air conditioner",
    category: "fan",
    kind: "recording",
    url: "/sounds/fan-window-ac.ogg",
    credit: {
      title: "Household Air Conditioner Window Mounted 02",
      author: "abhisheky948",
      url: "https://freesound.org/people/abhisheky948/sounds/625419/",
      license: "CC0-1.0",
    },
  },
  {
    id: "fan-climate-control",
    label: "Large climate control system",
    category: "fan",
    kind: "recording",
    url: "/sounds/fan-climate-control.ogg",
    credit: {
      title: "large climate control system CAMBIUM COLLEGE 130626_03",
      author: "klankbeeld",
      url: "https://freesound.org/people/klankbeeld/sounds/195852/",
      license: "CC-BY-4.0",
    },
  },
]);
