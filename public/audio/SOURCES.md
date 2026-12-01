# Audio source

- `kart-idle.mp3` — “Old Kart Engine Idle Sound” by Alex_Jauk, downloaded from [Pixabay](https://pixabay.com/sound-effects/film-special-effects-old-kart-engine-idle-sound-191129/).
- Use: Garage idle ambience for Motor Lab Racing.
- License: [Pixabay Content License](https://pixabay.com/service/license-summary/). The clip page marks the sound free to use under this license; attribution is optional. The audio is integrated into the game experience and is not offered as a standalone download.
- Loop treatment: skip the 0.24-second encoded lead-in, end 0.08 seconds early, and crossfade the final 0.20 seconds into the head to remove the pause at each repeat.

- `kart-racing.mp3` — “Go-Kart Passing” by Alex_Jauk, downloaded from [Pixabay](https://pixabay.com/sound-effects/city-go-kart-passing-193068/).
- Use: The in-race kart engine; its playback rate and level follow kart speed and throttle, and it follows the SFX volume control.
- License: [Pixabay Content License](https://pixabay.com/service/license-summary/). The clip page marks the sound free to use under this license; attribution is optional. The audio is integrated into the game experience and is not offered as a standalone download.
- Loop treatment: loop the steady 0.48-to-4.50 second engine section with a 0.24-second crossfade; stop with a short fade outside active driving.

## Música da garagem (procedural)

- Gerada em código por `src/music.js` com Web Audio (baixo pulsante em Lá menor, arpejo discreto e chimbal de ruído, em loop de 4 compassos). Não há arquivo de áudio.
- Não contém material de terceiros nem samples; é original deste projeto.
- Licença: licença do projeto.
- Uso: toca só na garagem, no canal "Música", e sai em fade quando o motor dá partida.

## Sons de interface e partida do motor

- Os sons de interface (`click`, `favorite`, `confirm`, `start`, `record`, `toggle`, `pause`) e a partida do motor são sintetizados em código em `src/sound.js`, sem arquivos nem samples de terceiros.
- Licença: licença do projeto.
