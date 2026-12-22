# Recorded sounds

How each loop in `public/sounds/` was made (see ADR 0003). All come from Freesound; the
catalog (`src/data/sounds.js`) holds each one's title, author, and license, and the app
credits them.

Every loop: 60 s taken from the original file at the offset below, 4 s equal-power
crossfade of the following audio over its start, 25 Hz high-pass, scaled toward
−14 dBFS RMS with a lookahead limiter holding peaks at −1 dBFS (at most 8 dB of
limiting), Ogg Opus 128 kb/s, 48 kHz stereo. The offset is the calmest 90 s window of the
file's first ~2.5 minutes, measured by sudden loudness events and loudness spread.

Heartbeats and purring were made with `--align`: the loop's length moves by up to 1.5 s so
the rhythm lines up across the seam (heartbeats with a 2 s crossfade).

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
| `appliance-washing-machine.ogg`   | [151269](https://freesound.org/s/151269/) | aiff     | 45         |
| `appliance-dryer.ogg`             | [169625](https://freesound.org/s/169625/) | wav      | 90         |
| `appliance-film-projector.ogg`    | [613836](https://freesound.org/s/613836/) | wav      | 0          |
| `fan-desktop-computer.ogg`        | [160465](https://freesound.org/s/160465/) | wav      | 30         |
| `fan-service-room.ogg`            | [187277](https://freesound.org/s/187277/) | wav      | 30         |
| `fire-forest-campfire.ogg`        | [248303](https://freesound.org/s/248303/) | wav      | 10         |
| `forest-she-oaks.ogg`             | [266656](https://freesound.org/s/266656/) | wav      | 85         |
| `forest-borneo-day.ogg`           | [253291](https://freesound.org/s/253291/) | wav      | 120        |
| `heartbeat-61.ogg`                | [369017](https://freesound.org/s/369017/) | wav      | 5          |
| `heartbeat-stethoscope.ogg`       | [632092](https://freesound.org/s/632092/) | wav      | 0          |
| `heartbeat-steady.ogg`            | [185067](https://freesound.org/s/185067/) | wav      | 0          |
| `hum-deep-ventilation.ogg`        | [503255](https://freesound.org/s/503255/) | wav      | 5          |
| `crickets-back-porch.ogg`         | [333221](https://freesound.org/s/333221/) | aiff     | 110        |
| `night-river-frogs.ogg`           | [466955](https://freesound.org/s/466955/) | wav      | 10         |
| `night-forest-ambience.ogg`       | [587907](https://freesound.org/s/587907/) | wav      | 0          |
| `crickets-night-call.ogg`         | [523439](https://freesound.org/s/523439/) | wav      | 0          |
| `night-spring-frogs.ogg`          | [95490](https://freesound.org/s/95490/)   | aiff     | 25         |
| `ocean-pacific.ogg`               | [174763](https://freesound.org/s/174763/) | flac     | 265        |
| `ocean-almeria.ogg`               | [253287](https://freesound.org/s/253287/) | wav      | 80         |
| `ocean-greece-rocks.ogg`          | [550915](https://freesound.org/s/550915/) | wav      | 5          |
| `purr-loud.ogg`                   | [106806](https://freesound.org/s/106806/) | wav      | 30         |
| `rain-light-street.ogg`           | [380651](https://freesound.org/s/380651/) | wav      | 0          |
| `rain-half-open-window.ogg`       | [158690](https://freesound.org/s/158690/) | aiff     | 110        |
| `rain-jungle.ogg`                 | [422052](https://freesound.org/s/422052/) | wav      | 50         |
| `rain-heavy.ogg`                  | [243629](https://freesound.org/s/243629/) | wav      | 5          |
| `rain-rooflight.ogg`              | [242724](https://freesound.org/s/242724/) | wav      | 25         |
| `shower.ogg`                      | [235574](https://freesound.org/s/235574/) | wav      | 0          |
| `stream-creek-rocks.ogg`          | [191360](https://freesound.org/s/191360/) | flac     | 5          |
| `stream-murmuring.ogg`            | [337614](https://freesound.org/s/337614/) | wav      | 0          |
| `stream-iceland-slow.ogg`         | [410605](https://freesound.org/s/410605/) | wav      | 0          |
| `stream-iceland-nature.ogg`       | [376202](https://freesound.org/s/376202/) | wav      | 20         |
| `thunder-rain-distant.ogg`        | [577846](https://freesound.org/s/577846/) | wav      | 65         |
| `thunder-rolling.ogg`             | [121148](https://freesound.org/s/121148/) | wav      | 115        |
| `thunder-distant-storm.ogg`       | [319566](https://freesound.org/s/319566/) | wav      | 85         |
| `thunder-storm.ogg`               | [278865](https://freesound.org/s/278865/) | wav      | 180        |
| `thunder-rainy-night.ogg`         | [614129](https://freesound.org/s/614129/) | wav      | 390        |
| `thunder-country.ogg`             | [107518](https://freesound.org/s/107518/) | wav      | 25         |
| `underwater-deep-sea.ogg`         | [193822](https://freesound.org/s/193822/) | aiff     | 15         |
| `underwater-ambience.ogg`         | [482167](https://freesound.org/s/482167/) | wav      | 20         |
| `vehicle-highway.ogg`             | [94305](https://freesound.org/s/94305/)   | wav      | 0          |
| `vehicle-highway-rain.ogg`        | [251646](https://freesound.org/s/251646/) | wav      | 0          |
| `vehicle-distant-traffic.ogg`     | [330427](https://freesound.org/s/330427/) | wav      | 50         |
| `vehicle-underground.ogg`         | [213891](https://freesound.org/s/213891/) | wav      | 25         |
| `waterfall-hidden.ogg`            | [632107](https://freesound.org/s/632107/) | wav      | 10         |
| `waterfall-thingvellir.ogg`       | [130232](https://freesound.org/s/130232/) | wav      | 0          |
| `waterfall-merano.ogg`            | [650699](https://freesound.org/s/650699/) | wav      | 25         |
| `waterfall-heather-river.ogg`     | [139264](https://freesound.org/s/139264/) | flac     | 30         |
| `wind-door.ogg`                   | [217186](https://freesound.org/s/217186/) | wav      | 10         |
| `wind-cactus.ogg`                 | [156414](https://freesound.org/s/156414/) | wav      | 20         |
| `wind-basement.ogg`               | [330406](https://freesound.org/s/330406/) | flac     | 105        |
