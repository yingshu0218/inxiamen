# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Identify existing rendered street rows carrying the explicit OSM sidewalk tag."""

import argparse
import gzip
import json
from pathlib import Path
import xml.etree.ElementTree as ET

from shapely import STRtree
from shapely.geometry import LineString, Polygon


def project(lon, lat):
    return (float(lon) - 118.125) * 101220, (24.48 - float(lat)) * 111100


def read_sidewalks(folder, island):
    nodes, ways = {}, {}
    for path in sorted(folder.glob('*.osm')):
        for _, element in ET.iterparse(path, events=['end']):
            if element.tag == 'node':
                nodes[element.get('id')] = project(element.get('lon'), element.get('lat'))
            elif element.tag == 'way':
                tags = {tag.get('k'): tag.get('v') for tag in element.findall('tag')}
                if tags.get('footway') == 'sidewalk':
                    key = int(element.get('id'))
                    version = int(element.get('version'))
                    if key not in ways or version >= ways[key][0]:
                        ways[key] = (version, element.get('timestamp'), tags,
                                     [node.get('ref') for node in element.findall('nd')])
            if element.tag in ('node', 'way', 'relation'):
                element.clear()
    sidewalks = []
    for key, (version, edited, tags, refs) in ways.items():
        if (tags.get('highway') != 'footway' or tags.get('bridge', 'no') != 'no'
                or tags.get('tunnel', 'no') != 'no' or tags.get('layer', '0') != '0'
                or tags.get('access') in ('no', 'private') or tags.get('area') == 'yes'
                or not all(ref in nodes for ref in refs) or len(refs) < 2):
            continue
        line = LineString([nodes[ref] for ref in refs])
        if line.length > 1 and island.covers(line):
            sidewalks.append((key, version, edited, tags, line))
    return sidewalks


def find_rows(geo, sidewalks):
    surfaces = [walk[4].buffer(0.85) for walk in sidewalks]
    index = STRtree(surfaces)
    manifest = json.loads((geo / 'street-stream/manifest.json').read_text())
    files = [manifest['core'], *(tile['file'] for tile in manifest['tiles'])]
    for filename in files:
        payload = geo / 'street-stream' / filename
        for row in json.loads(gzip.decompress(payload.read_bytes())):
            if row[:3] != [-1, 0, 0]:
                continue
            line = LineString(list(zip(row[3::2], row[4::2])))
            if line.length < 1:
                continue
            matches = [(line.intersection(surfaces[i]).length, int(i)) for i in index.query(line)]
            amount, match = max(matches, default=(0, 0))
            if amount < line.length * .96:
                continue
            key, version, edited, tags, _ = sidewalks[match]
            yield dict(osm=key, revision=version, edited=edited, surface=tags.get('surface'),
                       length=round(line.length, 2), record=row)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('osm', type=Path)
    parser.add_argument('geo', type=Path)
    parser.add_argument('output', type=Path)
    options = parser.parse_args()
    island = Polygon(json.loads((options.geo / 'islands.json').read_text())['xiamen'])
    sidewalks = read_sidewalks(options.osm, island)
    records = sorted(find_rows(options.geo, sidewalks), key=lambda row: (row['osm'], row['record']))
    options.output.write_text('[\n' + ',\n'.join('  ' + json.dumps(row, separators=(',', ':')) for row in records) + '\n]\n')
    print(f'{len(sidewalks)} tagged on-island ways, {len(records)} production sidewalk rows, '
          f'{len({row["osm"] for row in records})} distinct ways, {sum(row["length"] for row in records):.2f} m')


if __name__ == '__main__':
    main()
