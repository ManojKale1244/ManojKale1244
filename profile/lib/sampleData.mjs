/**
 * Deterministic sample GitHub data used ONLY when profile/data/github.json does not exist.
 * Cards rendered with this data display a "Sample data" badge.
 */
export function buildSampleGithubData(username) {
  const weeks = [];
  const today = new Date('2026-12-17T00:00:00Z');
  // 53 weeks * 7 days = 371 days ending today
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - (53 * 7 - 1));

  let totalContributions = 0;
  let dayIdx = 0;

  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start);
      cur.setUTCDate(start.getUTCDate() + dayIdx);
      const dateStr = cur.toISOString().slice(0, 10);

      // Deterministic pseudo-random pattern with a clear 24-day streak in weeks 34-37
      const hash = (w * 31 + d * 17 + (w ^ d) * 13) % 19;
      let count = 0;
      if (w >= 34 && w <= 37 && !(w === 37 && d > 3)) {
        count = 2 + (hash % 7);
      } else if (w === 52 && d >= 2) {
        count = 3 + (hash % 4);
      } else if (hash > 7) {
        count = (hash - 7) % 8;
      }

      totalContributions += count;
      const level =
        count === 0
          ? 'NONE'
          : count <= 2
            ? 'FIRST_QUARTILE'
            : count <= 4
              ? 'SECOND_QUARTILE'
              : count <= 6
                ? 'THIRD_QUARTILE'
                : 'FOURTH_QUARTILE';

      contributionDays.push({
        date: dateStr,
        contributionCount: count,
        contributionLevel: level,
      });
      dayIdx++;
    }
    weeks.push({ contributionDays });
  }

  return {
    isSample: true,
    username,
    followers: 11,
    stats: {
      commits: 418,
      prs: 29,
      issues: 14,
      stars: 16,
      repos: 27,
    },
    languages: [
      { name: 'JavaScript', color: '#f1e05a', size: 46000 },
      { name: 'TypeScript', color: '#3178c6', size: 22000 },
      { name: 'HTML', color: '#e34c26', size: 15000 },
      { name: 'CSS', color: '#563d7c', size: 9000 },
      { name: 'Java', color: '#b07219', size: 5000 },
      { name: 'Python', color: '#3572A5', size: 3000 },
    ],
    calendar: {
      totalContributions,
      weeks,
    },
  };
}

/**
 * Compute total, current streak, and longest streak (with start/end dates) from calendar weeks.
 */
export function computeStreaks(weeks) {
  const days = weeks.flatMap((w) => w.contributionDays);
  if (!days.length) {
    return {
      total: 0,
      current: { length: 0, start: '', end: '' },
      longest: { length: 0, start: '', end: '' },
    };
  }

  let longest = { length: 0, start: '', end: '' };
  let runLen = 0;
  let runStart = '';

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runLen === 0) runStart = day.date;
      runLen++;
      if (runLen > longest.length) {
        longest = { length: runLen, start: runStart, end: day.date };
      }
    } else {
      runLen = 0;
    }
  }

  // Current streak: walk backwards from last day (allow today=0 if yesterday>0)
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx--;
  }
  let curLen = 0;
  let curEnd = idx >= 0 ? days[idx].date : '';
  let curStart = curEnd;
  while (idx >= 0 && days[idx].contributionCount > 0) {
    curStart = days[idx].date;
    curLen++;
    idx--;
  }

  const total = days.reduce((s, d) => s + d.contributionCount, 0);
  return {
    total,
    current: { length: curLen, start: curStart, end: curEnd },
    longest,
  };
}
