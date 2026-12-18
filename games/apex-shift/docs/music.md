# Music and effects

Apex Shift synthesizes six original instrumental loops in the browser. The score lives in [audio.js](../play/src/audio.js). Playback is local and needs no sample files. Audio begins after a user gesture. On systems without Web Audio the game runs silently.

| Index | Setting | Song | BPM | Character |
| --- | --- | --- | ---: | --- |
| 0 | Garage | After Hours | 96 | D minor, swung keys and a soft kick |
| 1 | City | Voltage Run | 128 | A minor, sawtooth lead and four-on-the-floor drums |
| 2 | Forest | Canopy Echo | 111 | E Dorian, syncopated percussion and a triangle lead |
| 3 | Space | Zero Periapsis | 146 | C♯ Lydian, half-time snare and high arpeggios |
| 4 | Desert | Dust Signal | 137 | B Phrygian, square-wave riff and broken kick pattern |
| 5 | Coast | Tidal Light | 118 | C major, bright chords and a skipping bass line |

## Integration

Create one `new Racer.Sound()` per game session. Call `unlock()` from a click, key press or touch handler. Repeated calls reuse the same context. The public song list is `Racer.songs`, with a name, biome and bpm for each index.

| Method | Purpose |
| --- | --- |
| `play(index)` | Switch songs, fading the previous mix. Re-selecting the current song keeps its position. |
| `setVolume(music, sfx)` | Set both levels independently from 0 to 1, even before unlock. |
| `drive(speedMps, maxSpeedMps, gas, sliding)` | Update the motor, wind and skid sounds once per frame. Use metres per second for both speeds and booleans for the last two arguments. |
| `park()` | Fade and stop the motor and road noise while leaving the soundtrack playing. |
| `cue(name)` | Play a one-shot `click`, `count`, `go`, `impact` or `finish`. Impacts have a 180 ms cooldown. |
| `suspend(true)` and `suspend(false)` | Pause and resume the audio clock and scheduler when the game loses and regains focus. |

The music and effects buses feed a shared compressor. Each score runs for 32 bars in 4/4. Eight bars introduce the hook, eight answer it, eight thin the arrangement and build back up, then eight alternate the two melodies. The scheduler wakes every 80 ms and queues 280 ms of music against the audio clock. A long stall resets the scheduling deadline to avoid bursting overdue notes.

The engine approximates six gears from the fraction of top speed. A sawtooth oscillator and a slightly detuned triangle harmonic respond to gear changes and throttle. Filtered noise adds wind and tire slip. The engine stays allocated between frames.

## Editing and testing

Each score specifies a MIDI root and seven semitone offsets. Chord digits select zero-based scale degrees for eight bars. A hook or reply has two 16-character patterns, one per bar. A digit triggers a note, with 7 representing the next octave. A dot is a rest. Bass degrees are relative to the current chord. Kick and snare use `x` for hits. Swing delays odd sixteenth notes by a fraction of one step.

Run `node --test games/apex-shift/tests/audio.test.js` to check scheduling across all six full loops, volume changes, engine lifetime, focus and event sounds. These tests simulate the browser's audio clock. For a listening check, change circuits, mute each bus independently, accelerate through a gear change, skid and return to the garage.
