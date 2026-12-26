# Audios personalizados (`.mp3`) — Rooftop Runner

Sube tus propios archivos de voz, efectos de sonido o música directamente en esta carpeta (`public/assets/audio/`).
El juego los detecta, precarga y reproduce **automáticamente** sin necesidad de editar código ni archivos JSON.

Cualquier archivo que **no exista** o no se pueda decodificar usará automáticamente el efecto o la música sintetizada integrada como respaldo.

## Archivos soportados

| Archivo | Evento en el juego | Método en `AudioManager.ts` |
| --- | --- | --- |
| `jump.mp3` | Salto | `playJump()` |
| `roll.mp3` | Rodar / fast-fall | `playSlide()` |
| `crash.mp3` | Choque / Game Over | `playCrash()` |
| `pizza.mp3` | Recoger pizza | `playSpecialCollect('pizza')` |
| `burger.mp3` | Recoger hamburguesa | `playSpecialCollect('burger')` |
| `barca.mp3` | Recoger balón de fútbol | `playSpecialCollect('football')` |
| `voley.mp3` | Recoger balón de voley | `playSpecialCollect('volleyball')` |
| `fever.mp3` | Activar Fiebre Kaka's x2 | `playFeverStart()` |
| `jackpot.mp3` | Recoger Caja Sorpresa | `playJackpot()` |
| `nearmiss.mp3` | Esquive al límite (near-miss) | `playNearMiss()` |
| `music.mp3` | Música de fondo en loop (reemplaza el synthwave y sube `playbackRate` a `1.07` en modo `'fever'`) | `startMusic()` / `setMusicIntensity()` |

## Recomendaciones

- Usa formato **MP3** estándar (ej. 44.1 kHz, 96–192 kbps) y clips cortos para los efectos/voces (0.3–2.0 s).
- Para evitar eco al recoger ítems seguidos, los efectos custom tienen un cooldown de ~250 ms por slot.
- Las rutas se cargan de forma relativa (`./assets/audio/<archivo>.mp3`) para funcionar tanto en web como en Capacitor Android/iOS.
- Después de agregar o reemplazar archivos `.mp3`, ejecuta `npm run build` y `npx cap sync android` para incluirlos en el APK.
