# Modelos 3D Opcionales (`.glb`) — Pipeline Offline

Coloca aquí tus modelos GLB listos para producción (empaquetados 100% offline dentro del APK vía `public/assets/models/`). Si alguno no existe, el juego usa automáticamente la geometría HD procedural actual como fallback transparente.

## Archivos soportados

| Archivo | Uso en el juego | Orientación / Escala recomendada |
| --- | --- | --- |
| `runner.glb` | Corredor principal (`Player.ts`) con `THREE.AnimationMixer` | Altura ~`1.80 m`, pies apoyados en `y = 0`, mirando hacia `-Z` (espalda hacia cámara en `+Z`) |
| `train.glb` | Vagones/trenes del viaducto (`TrackManager.ts`) | Ancho ~`2.15 m`, alto ~`3.20 m` (techo caminable en `y = 3.2`), largo ~`14.0 m`, frente hacia `+Z` |
| `car.glb` | Vehículos del tráfico en la avenida inferior (`CityScenery.ts`) | Ancho ~`1.9 m`, largo ~`4.2 m`, ruedas apoyadas en `y = 0` |

## Nombres de clips de animación para `runner.glb`

`Player.ts` busca automáticamente estos clips en `gltf.animations` (búsqueda insensible a mayúsculas/minúsculas o por coincidencia parcial):

- `Run` — Ciclo de carrera principal (loop)
- `Jump` — Salto / vuelo parkour
- `Roll` — Deslizamiento / voltereta baja bajo barreras altas
- `Idle` — Postura de espera en pantalla `READY`

> Nota: Tras añadir o actualizar archivos `.glb`, ejecuta `npm run build && npx cap sync android` para empaquetarlos en el APK.
