export type SlipLeg = {
  id: string;
  matchId: string;
  league: string;
  home: string;
  away: string;
  market: string;
  selection: string;
  label: string;
  prob: number;
  fairOdd: number;
  marketOdd: number;
  evPct: number;
};

export function combinedSlip(legs: SlipLeg[]) {
  if (legs.length === 0) {
    return { prob: 0, fairOdd: 0, marketOdd: 0, evPct: 0 };
  }
  const prob = legs.reduce((acc, l) => acc * l.prob, 1);
  const fairOdd = prob > 0 ? 1 / prob : 0;
  const marketOdd = legs.reduce((acc, l) => acc * l.marketOdd, 1);
  const evPct = prob > 0 ? (prob * marketOdd - 1) * 100 : 0;
  return {
    prob,
    fairOdd: Number(fairOdd.toFixed(2)),
    marketOdd: Number(marketOdd.toFixed(2)),
    evPct: Number(evPct.toFixed(1)),
  };
}
