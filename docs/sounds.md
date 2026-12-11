# Recorded sounds

How each loop in `public/sounds/` was made (see ADR 0003). All come from Freesound; the
catalog (`src/data/sounds.js`) holds each one's title, author, and license, and the app
credits them.

Every loop: 60 s taken from the original file at the offset below, 4 s equal-power
crossfade of the following audio over its start, 25 Hz high-pass, scaled toward
−14 dBFS RMS with a lookahead limiter holding peaks at −1 dBFS (at most 8 dB of
limiting), Ogg Opus 128 kb/s, 48 kHz stereo. The offset is the calmest 90 s window of the
file's first ~2.5 minutes, measured by sudden loudness events and loudness spread.

| File                              | Freesound                                 | Original | Offset (s) |
| --------------------------------- | ----------------------------------------- | -------- | ---------- |
| `rain-forest-brazil.ogg`          | [585845](https://freesound.org/s/585845/) | wav      | 10         |
| `rain-banana-trees.ogg`           | [512334](https://freesound.org/s/512334/) | wav      | 0          |
| `rain-forest-drops.ogg`           | [670303](https://freesound.org/s/670303/) | wav      | 5          |
| `rain-terrace-roof.ogg`           | [450360](https://freesound.org/s/450360/) | flac     | 5          |
| `rain-skylight.ogg`               | [137292](https://freesound.org/s/137292/) | flac     | 15         |
| `rain-spring-city.ogg`            | [852917](https://freesound.org/s/852917/) | wav      | 65         |
| `crickets-night-woods.ogg`        | [532301](https://freesound.org/s/532301/) | wav      | 35         |
| `crickets-night-forest.ogg`       | [405515](https://freesound.org/s/405515/) | wav      | 5          |
| `crickets-cuetzalan.ogg`          | [336602](https://freesound.org/s/336602/) | wav      | 0          |
| `crickets-georgia.ogg`            | [197328](https://freesound.org/s/197328/) | wav      | 50         |
| `crickets-thailand.ogg`           | [177687](https://freesound.org/s/177687/) | flac     | 40         |
| `crickets-rural-summer.ogg`       | [425425](https://freesound.org/s/425425/) | wav      | 25         |
| `water-waterfall-river.ogg`       | [669180](https://freesound.org/s/669180/) | wav      | 5          |
| `water-winter-river.ogg`          | [611207](https://freesound.org/s/611207/) | wav      | 50         |
| `water-small-river.ogg`           | [124733](https://freesound.org/s/124733/) | wav      | 0          |
| `water-praia-grande.ogg`          | [243670](https://freesound.org/s/243670/) | wav      | 90         |
| `water-big-waves.ogg`             | [412308](https://freesound.org/s/412308/) | wav      | 15         |
| `water-calm-seawash.ogg`          | [176617](https://freesound.org/s/176617/) | flac     | 25         |
| `fan-bathroom.ogg`                | [151245](https://freesound.org/s/151245/) | flac     | 50         |
| `fan-airplane-beijing-moscow.ogg` | [412003](https://freesound.org/s/412003/) | wav      | 75         |
| `fan-airplane-a330.ogg`           | [456092](https://freesound.org/s/456092/) | wav      | 35         |
| `fan-dorm-ac.ogg`                 | [441840](https://freesound.org/s/441840/) | wav      | 5          |
| `fan-window-ac.ogg`               | [625419](https://freesound.org/s/625419/) | wav      | 0          |
| `fan-climate-control.ogg`         | [195852](https://freesound.org/s/195852/) | flac     | 75         |
