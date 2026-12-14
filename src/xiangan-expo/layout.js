import { localFrame } from '../landmark-forms.js';

// Local metres. U follows the west-to-east lobby axis, V points toward the bay.
export const expoPoint = localFrame([8034.03, -8674.58], .87499694);
export const expoGround = 2;
export const expoInterfaces = {
  west: [-103, -45],
  east: [947, -45],
  north: [585, -389],
};

// Roof edges traced in the rectified January ortho. The landward row has seven
// halls, the bay row starts at the fourth column after the separate conference site.
const landwardEdges = [-55, 96, 235, 373, 510, 647, 784, 914];
const bayEdges = [380, 510, 647, 784, 914];
export const halls = [landwardEdges, bayEdges].flatMap((edges, row) =>
  edges.slice(1).map((right, i) => ({
    number: (row ? 8 : 1) + i, left: edges[i], right,
    inner: row ? -3 : -90, outer: row ? 267 : -358,
  })));

export const lobbies = [
  { label: '西登录厅', start: -34, end: 119, side: -1 },
  { label: '东登录厅', start: 767, end: 914, side: 1 },
];

export const bridges = [163, 300, 577, 715];
// Flat longitudinal galleries flank the open garden; neither spans the whole courtyard.
export const galleries = [[-90, -68], [-25, -3]];
