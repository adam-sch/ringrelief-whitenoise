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
| `crickets-salem-oregon.ogg`       | [399328](https://freesound.org/s/399328/) | wav      | 45         |
| `crickets-backyard-evening.ogg`   | [195969](https://freesound.org/s/195969/) | wav      | 35         |
| `crickets-france-garden.ogg`      | [521842](https://freesound.org/s/521842/) | wav      | 10         |
| `crickets-michigan-forest.ogg`    | [347049](https://freesound.org/s/347049/) | wav      | 20         |
| `crickets-korea-chorus.ogg`       | [841277](https://freesound.org/s/841277/) | wav      | 0          |
| `crickets-calm-evening.ogg`       | [376054](https://freesound.org/s/376054/) | wav      | 0          |
| `crickets-cicadas-afternoon.ogg`  | [592110](https://freesound.org/s/592110/) | wav      | 20         |
| `crickets-amazon-night.ogg`       | [473570](https://freesound.org/s/473570/) | wav      | 50         |
| `crickets-forest-night.ogg`       | [751465](https://freesound.org/s/751465/) | wav      | 75         |
| `crickets-night-field.ogg`        | [530920](https://freesound.org/s/530920/) | wav      | 30         |
| `crickets-lebanon-night.ogg`      | [319941](https://freesound.org/s/319941/) | wav      | 10         |
| `crickets-summer-morning.ogg`     | [179289](https://freesound.org/s/179289/) | wav      | 60         |
| `crickets-montenegro-beach.ogg`   | [198229](https://freesound.org/s/198229/) | wav      | 10         |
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
| `claude-mountain-stream.ogg`      | [204904](https://freesound.org/s/204904/) | wav      | 270        |
| `claude-waves.ogg`                | [400632](https://freesound.org/s/400632/) | wav      | 155        |
| `claude-fireplace.ogg`            | [484338](https://freesound.org/s/484338/) | wav      | 10         |
| `claude-steam-train.ogg`          | [442209](https://freesound.org/s/442209/) | wav      | 15         |
| `claude-underwater-lake.ogg`      | [197751](https://freesound.org/s/197751/) | flac     | 10         |
| `claude-purr.ogg`                 | [376378](https://freesound.org/s/376378/) | wav      | 70         |
