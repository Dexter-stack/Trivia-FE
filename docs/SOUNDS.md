# Game sound

All sound goes through one module, `src/sound/sound.js` (Web Audio, no library).
Every sound has a synthesized version in `src/sound/synth.js`, so the game works
with no audio files at all. To use real recordings instead, add files to
`public/sounds/` and list them in `public/sounds/manifest.json`.

## Adding files

1. Put the files in `public/sounds/`. Keep each effect under 50 KB (mp3 or ogg,
   mono, 22–44 kHz). Music loops can be larger but should loop cleanly.
2. Map each sound's name to its file in `public/sounds/manifest.json`:

   ```json
   {
     "click": "click.mp3",
     "correct": "correct.ogg",
     "music-lobby": "lobby-loop.ogg",
     "music-round": "round-loop.ogg"
   }
   ```

Anything not listed, or that fails to load, falls back to its synthesized version.
Files load once, after the first tap or key press.

| Name | When it plays |
|---|---|
| `click` | Any button press (`.btn`, `.icon-btn`, header buttons) |
| `join` | A player joins the lobby |
| `tick` | Each of the last 5 seconds of a round |
| `tickHigh` | The last 3 seconds (instead of `tick`) |
| `roundStart` | A round starts |
| `boss` | A boss round starts (instead of `roundStart`) |
| `correct` | Your answer is right |
| `wrong` | Your answer is wrong |
| `streak` | 3, 5, 10 (then every 5) rounds solved in a row |
| `fever` | Fever starts or heats up (the server's multiplier went up), instead of `streak` |
| `timeUp` | The clock runs out before you solved it |
| `reveal` | The scoreboard reveal between rounds |
| `fanfare` | The final podium (and the end of a solo game) |
| `levelUp` | A stars card shows "Level up!" |
| `music-lobby` | Background loop in the lobby and between rounds |
| `music-round` | Background loop during rounds (and solo play) |

## Behaviour

- Nothing plays until the first tap, click or key press (browser autoplay rules).
- At most 4 effects at once (a couple more for important ones like correct, wrong
  and the fanfare), and the same effect is not repeated within 70 ms.
- Music crossfades over 1.2 s between tracks, stops while muted or at 0 volume,
  and all audio pauses while the tab is hidden.
- The header's mute button and the sound settings (music and effects volume, and
  vibration) are saved in localStorage under `rebus.sound`. Music defaults to 25%.
- Vibration (`HAPTICS` in `src/sound/sound.js`): `correct`, `wrong`, `fever`,
  `boss`, `timeUp` and `levelUp` also buzz where `navigator.vibrate` exists (Android;
  iPhones have none, and the setting is hidden there). Off when muted, when turned
  off in sound settings, and in hidden tabs. It has its own switch, so effects at
  0% still buzz.
