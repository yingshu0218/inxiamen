import panels from './lot-atlas.json' with {type:'json'};

// Partition on a clear X or Z gap at shader creation time. Only the
// overlapping leaves need multiple bounds tests. The baker stores their
// common pixels in both rectangles, including on the old Wutong edge.
function lookup(rows) {
  const cuts = [];
  for (let axis = 0; axis < 2; axis++) {
    const sorted = rows.toSorted((a,b) => a[axis]-b[axis]);
    let end = -Infinity;
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i-1];
      end = Math.max(end, prev[axis]+prev[axis+2]);
      if (end <= sorted[i][axis]) {
        cuts.push({axis, sorted, i, end, balance: Math.abs(rows.length-2*i)});
      }
    }
  }
  if (cuts.length) {
    const {axis,sorted,i,end} = cuts.sort((a,b) => a.balance-b.balance)[0];
    const test = axis ? 'gXZ.y' : 'gXZ.x';
    return `if (${test} < ${end}.) {
      ${lookup(sorted.slice(0,i))}
    } else {
      ${lookup(sorted.slice(i))}
    }`;
  }
  return rows.map(([x,z,w,h,u,v]) => `if (
    all(greaterThanEqual(gXZ,vec2(${x}.,${z}.))) &&
    all(lessThan(gXZ,vec2(${x+w}.,${z+h}.)))) {
      lotPixel=gXZ+vec2(${u-x}.,${v-z}.);
    }`).join(' else ');
}

export const lotSelection = lookup(Object.values(panels));
