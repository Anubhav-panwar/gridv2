export interface V101FieldRep {
  id: string;
  name: string;
  ini: string;
  role: string;
  st: 'visit' | 'travel' | 'idle' | 'off';
  where: string;
  since: string;
  short: string;
  km: string;
  visits: string;
  pts: number[][];
  stops: Array<{ n: string; i: number; label: string; idle?: boolean }>;
  legs: Array<Array<string | number>>;
  routeText: string;
  checkin: string;
  duty: string;
  dist: string;
  travel: string;
  onsite: string;
  vt: string;
  idle: string;
  tl: Array<Array<string>>;
}
