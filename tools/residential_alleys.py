"""Shared centre lines and clear widths for the building and paving exports."""
import json
from pathlib import Path

from shapely import LineString, STRtree


def load_villages():
    root = Path(__file__).resolve().parents[1] / 'src/residential'
    def read(name):
        return json.loads((root / (name + '.json')).read_bytes())

    first = read('xiaodongshan')
    sample = next(row for row in read('island-profile-sources') if row['id'] == first['sample'])
    first['lanes'] = sample['lanes'] + first['additionalLanes']
    return [first, read('andou'), *read('island-villages')]


def alley_index(villages, kind=None):
    """Include every corridor for clearance, or one surface class for paving."""
    return STRtree([LineString(row['line']).buffer(row['halfWidth'], quad_segs=3,
                    join_style='mitre', mitre_limit=1.6)
                    for village in villages for row in village['lanes']
                    if kind is None or row.get('kind', 'walk') == kind])
