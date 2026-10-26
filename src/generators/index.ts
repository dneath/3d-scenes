import { folds } from './folds';
import { silk } from './silk';
import { fluid } from './fluid';
import { stilllife } from './stilllife';
import { horizon } from './horizon';
import { sweeps } from './sweeps';
import { imported } from './imported';
import type { GeneratorDef, GeneratorId } from './types';

export const GENERATORS: Record<GeneratorId, GeneratorDef> = { folds, silk, fluid, stilllife, horizon, sweeps, imported };
export const GENERATOR_ORDER: GeneratorId[] = ['folds', 'silk', 'fluid', 'stilllife', 'horizon', 'sweeps', 'imported'];
export type { GeneratorId, GeneratorDef, GenItem } from './types';
