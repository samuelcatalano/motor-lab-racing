import { kartodromoCatalog } from './data/kartodromo-catalog.js';
import { kartodromoGeometry } from './data/kartodromo-geometry.js';

// Junta o catálogo (nome, metragem de referência, fonte) com a geometria usada pela simulação.
export const kartodromoTracks = kartodromoCatalog.map((meta) => ({ ...meta, ...kartodromoGeometry[meta.id] }));
