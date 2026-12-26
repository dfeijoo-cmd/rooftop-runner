import { Engine } from './game/Engine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const app = document.getElementById('app');

if (!canvas || !app) {
  throw new Error('No se encontraron los elementos #game-canvas o #app en index.html');
}

const engine = new Engine(canvas, app);

window.addEventListener('beforeunload', () => {
  engine.destroy();
});
