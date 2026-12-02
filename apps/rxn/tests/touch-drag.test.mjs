// The chart's finger bridge keeps its tests beside it (components/chart/touch-drag.test.mjs), where `npm test` does not
// look: run from here, so the rule «a line a finger moved is reviewed before it is sent» is held on every run.
import '../components/chart/touch-drag.test.mjs';
