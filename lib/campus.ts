// Campus places people can pick from. Rename these to your college's real places.
export const LOCATIONS = [
  "Library",
  "Canteen",
  "Main Gate",
  "Admin Block",
  "Block A",
  "Block B",
  "Block C",
  "Labs",
  "Auditorium",
  "Sports Ground",
  "Hostel",
  "Parking",
] as const;

// Which places are close to each other (listed once; the lookup works both ways).
const NEARBY: [string, string][] = [
  ["Library", "Block A"],
  ["Library", "Admin Block"],
  ["Canteen", "Block B"],
  ["Canteen", "Hostel"],
  ["Main Gate", "Parking"],
  ["Main Gate", "Admin Block"],
  ["Block A", "Block B"],
  ["Block B", "Block C"],
  ["Block C", "Labs"],
  ["Labs", "Block A"],
  ["Auditorium", "Admin Block"],
  ["Auditorium", "Canteen"],
  ["Sports Ground", "Hostel"],
  ["Sports Ground", "Parking"],
];

export const SCORE_SAME = 100;
export const SCORE_NEARBY = 60;
export const SCORE_ELSEWHERE = 20;

export function isNearby(a: string, b: string): boolean {
  return NEARBY.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function locationScore(a: string, b: string): number {
  if (a === b) return SCORE_SAME;
  return isNearby(a, b) ? SCORE_NEARBY : SCORE_ELSEWHERE;
}
