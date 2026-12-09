export type PaperTheme = 'ruled' | 'grid' | 'sketch' | 'lab' | 'storybook';

export type DiagramKind =
  | 'star'
  | 'compass'
  | 'airplane'
  | 'atom'
  | 'rocket'
  | 'owl'
  | 'crown'
  | 'trophy';

export type IllustrationKind =
  | 'cat'
  | 'glider'
  | 'compass'
  | 'owl'
  | 'atom'
  | 'rocket'
  | 'crown'
  | 'trophy';

export type BookDiagramKind =
  | 'meadow_botany'
  | 'butterfly_study'
  | 'paper_fold'
  | 'wind_currents'
  | 'bearing_arc'
  | 'map_scale'
  | 'owl_feather'
  | 'night_sky'
  | 'bohr_shells'
  | 'spectrum_bars'
  | 'trajectory_arc'
  | 'thrust_vector'
  | 'apogee_orbit'
  | 'gem_facets'
  | 'exam_rubric';

export interface BookDiagramSpec {
  id: string;
  page: 'left' | 'right';
  x: number;
  y: number;
  width: number;
  height: number;
  kind: BookDiagramKind;
  caption?: string;
}

export interface TextBlockSpec {
  id: string;
  page: 'left' | 'right';
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
}

export interface IllustrationTargetSpec {
  id: string;
  page: 'left' | 'right';
  x: number;
  y: number;
  width: number;
  height: number;
  points: number;
  coins: number;
  kind: IllustrationKind;
  variant?: string;
  caption: string;
}

export interface EraserSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
}

export interface RulerSpec {
  x: number;
  y: number;
  length: number;
  thickness: number;
  angle: number;
}

export interface TapePatchSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  frictionMultiplier: number;
}

export interface KnockablePropSpec {
  kind: 'pencil' | 'cube';
  x: number;
  y: number;
  angle: number;
}

export interface PaperclipBonusSpec {
  x: number;
  y: number;
}

export interface BookLevelSpec {
  id: number;
  pageNumberLeft: number;
  pageProgress: number;
  theme: PaperTheme;
  subjectTitle: string;
  leftNote: string;
  rightNote: string;
  parTimeSeconds: number;
  rewardCoins: number;
  startPos: { x: number; y: number; angle?: number };
  illustrations: IllustrationTargetSpec[];
  diagrams?: BookDiagramSpec[];
  textBlocks: TextBlockSpec[];
  target: {
    x: number;
    y: number;
    radius: number;
    bullseyeRadius: number;
    diagram: DiagramKind;
    caption: string;
  };
  erasers: EraserSpec[];
  rulers: RulerSpec[];
  tapePatches: TapePatchSpec[];
  knockables: KnockablePropSpec[];
  paperclip?: PaperclipBonusSpec;
}
