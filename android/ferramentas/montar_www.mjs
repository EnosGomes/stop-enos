// Coloca as telas do jogo nos assets do app da TV.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { montar } from '../../ferramentas/montar.mjs';

await montar(path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/src/main/assets/www'), { app: true });
