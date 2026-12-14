// The old straight footway from the east door ends inside the new paved
// junction. Its complete width is covered by the museum apron and inlay.
export function replacesMuseumEntranceFootway(record) {
  if (record.way || record.sidewalk || record.length !== 7 ||
      record[0] !== -1 || record[1] !== 0 || record[2] !== 0) return false;
  const [,,, x, z, endX, endZ] = record;
  return (x === -2052 && z === -1516 && endX === -2019 && endZ === -1526) ||
    (x === -2019 && z === -1526 && endX === -2052 && endZ === -1516);
}
