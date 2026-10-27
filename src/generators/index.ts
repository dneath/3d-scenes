import { folds } from './folds';
import { silk } from './silk';
import { fluid } from './fluid';
import { stilllife } from './stilllife';
import { stage } from './stage';
import { strata } from './strata';
import { terraces } from './terraces';
import { horizon } from './horizon';
import { sweeps } from './sweeps';
import { imported } from './imported';
import type { GeneratorDef, GeneratorId } from './types';

export const GENERATORS: Record<GeneratorId, GeneratorDef> = { folds, silk, fluid, stilllife, stage, strata, horizon, terraces, sweeps, imported };
export const GENERATOR_ORDER: GeneratorId[] = ['folds', 'silk', 'fluid', 'stilllife', 'stage', 'strata', 'horizon', 'terraces', 'sweeps', 'imported'];
export type { GeneratorId, GeneratorDef, GenItem } from './types';
