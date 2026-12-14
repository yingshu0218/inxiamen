export const AIRLINES = [
  { id: 'xiamenair', name: '厦门航空', registration: 'B-7838', skin: 'xiamenair.jpg', engine: 'genx.jpg' },
  { id: 'hainan', name: '海南航空', registration: 'B-7839', skin: 'hainan.webp', engine: 'ge-nacelles.webp' },
  { id: 'china-southern', name: '中国南方航空', registration: 'B-1128', skin: 'china-southern.webp', engine: 'ge-nacelles.webp' },
];

export function getAirline(id) {
  return AIRLINES.find(airline => airline.id === id) ?? AIRLINES[0];
}
