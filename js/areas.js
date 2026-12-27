// The places past the ends of the block. Each has its own thing to do:
// the woods (shake trees, bounce on mushrooms), the docks (fish for furniture, chase crabs, build a sandcastle),
// the fairground (ride everything, ring the bell, pop balloons).
import { Forest, FOREST, GATE } from './forest.js';
import { Fair, FAIR } from './fair.js';
import { Cove, COVE } from './docks.js';

// every place you can walk to: how big it is, what it is called, and where its signposts stand
export const AREAS = {
  forest: { make: (s, r, g) => new Forest(s, r, g), size: FOREST, wall: '#2a5f43', title: 'The woods', name: 'the woods', done: 'You found every cap in the woods! Bonus: 20 caps', gates: { town: GATE, cove: { x: 16.8, z: -1.6 } }, camp: { x: -6.2, z: 3.6 } },
  cove: { make: (s, r, g) => new Cove(s, r, g), size: COVE, wall: '#3aa7c2', title: 'The docks', name: 'the docks', done: 'You found every cap at the docks! Bonus: 20 caps', gates: { forest: { x: -15, z: 1.8 } }, camp: { x: -1, z: 4 } },
  fair: { make: (s, r, g) => new Fair(s, r, g), size: FAIR, wall: '#3f8a55', title: 'The fairground', name: 'the fairground', done: 'You found every cap at the fair! Bonus: 20 caps', gates: { town: { x: 15, z: 1.9 } }, camp: { x: 5.6, z: 3.4 } },
};

// what lies past the left and right end of each map
export const EDGES = { town: { '-1': 'fair', 1: 'forest' }, fair: { 1: 'town' }, forest: { '-1': 'town', 1: 'cove' }, cove: { '-1': 'forest' } };
