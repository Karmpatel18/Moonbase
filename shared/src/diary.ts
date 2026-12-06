import { pickOne, type RngState } from './rng.ts';
import type {
  DiaryEntry,
  Memory,
  StoryOfDaySummary,
  VillageState,
  Villager,
} from './types.ts';

function moodDescriptor(mood: number): string {
  if (mood >= 35) return 'uplifted';
  if (mood >= 12) return 'content';
  if (mood <= -35) return 'rattled';
  if (mood <= -12) return 'irritable';
  return 'steady';
}

function formatMemorySentence(
  rng: RngState,
  v: Villager,
  m: Memory,
  state: VillageState
): string {
  const sourceName = m.sourceId
    ? state.villagers.find((x) => x.id === m.sourceId)?.name ??
      state.players[m.sourceId]?.name ??
      'someone'
    : 'someone';

  if (m.sourceType === 'heard') {
    const hedge =
      m.certainty >= 0.7
        ? `I'm fairly convinced`
        : m.certainty >= 0.45
          ? `I'm half-sure`
          : `I'm not completely sure, yet`;
    return `${hedge} after talking to ${sourceName} at ${m.whereName}: ${m.summary.replace(`${sourceName} told me that `, '')}.`;
  }

  const toneLead = v.traits.includes('grumpy')
    ? pickOne(rng, ['Honestly,', 'If you ask me,', 'Not my favorite part of the shift —'])
    : v.traits.includes('kind')
      ? pickOne(rng, ['I was glad that', 'It warmed my helmet when', 'Looking back,'])
      : v.traits.includes('proud')
        ? pickOne(rng, ['Naturally,', 'I handled it well when', 'For the record,'])
        : pickOne(rng, ['Earlier today,', 'Over by ' + m.whereName + ',', 'During my cycle,']);

  return `${toneLead} ${m.summary.charAt(0).toLowerCase()}${m.summary.slice(1)} (at ${m.whereName}).`;
}

export function generateDailyDiaries(state: VillageState, dayToWrite: number): void {
  for (const v of state.villagers) {
    if (v.diary.some((d) => d.day === dayToWrite)) continue;

    const dayMemories = v.memories.filter((m) => m.day === dayToWrite);
    const linkedEventIds = Array.from(new Set(dayMemories.map((m) => m.eventId)));
    const believedRumorIds = Array.from(
      new Set(dayMemories.map((m) => m.rumorId).filter((x): x is string => Boolean(x)))
    );

    const moodLabel = moodDescriptor(v.mood);
    let text = '';

    if (dayMemories.length === 0) {
      const quietLines = [
        `Sol ${dayToWrite}: Quiet shift around ${v.job.toLowerCase()} duties. Spent the dark hours checking seals and resting in my quarters.`,
        `Sol ${dayToWrite}: Low-key cycle across the Moonbase. Kept my head down, watched the lights along the plaza, and turned in early.`,
      ];
      text = pickOne(state.rng, quietLines);
    } else {
      // Pick up to 4 most emotionally salient memories
      const top = [...dayMemories]
        .sort((a, b) => Math.abs(b.emotionalWeight) - Math.abs(a.emotionalWeight))
        .slice(0, 4);

      const opening =
        v.mood >= 20
          ? `Sol ${dayToWrite} felt hopeful up here on the regolith.`
          : v.mood <= -20
            ? `Sol ${dayToWrite} wore on my nerves.`
            : `Sol ${dayToWrite} brought plenty to think about.`;

      const sentences = top.map((m) => formatMemorySentence(state.rng, v, m, state));

      // Personal reflection based on strongest relationship
      const strongest = Object.values(v.opinions).sort(
        (a, b) => Math.abs(b.sentiment) - Math.abs(a.sentiment)
      )[0];
      let reflection = '';
      if (strongest && Math.abs(strongest.sentiment) >= 20) {
        const otherName =
          state.villagers.find((x) => x.id === strongest.targetId)?.name ??
          state.players[strongest.targetId]?.name;
        if (otherName) {
          reflection =
            strongest.sentiment > 0
              ? ` I'm grateful to have ${otherName} in this settlement.`
              : ` Things with ${otherName} still feel tense under the dome.`;
        }
      }

      text = `${opening} ${sentences.join(' ')}${reflection}`;
    }

    const entry: DiaryEntry = {
      id: `diary_${v.id}_d${dayToWrite}`,
      day: dayToWrite,
      moodLabel,
      text,
      linkedEventIds,
      believedRumorIds,
    };

    v.diary.unshift(entry);
    if (v.diary.length > 20) v.diary.length = 20;
  }
}

export function buildStoryOfDay(state: VillageState, day: number): StoryOfDaySummary {
  const dayEvents = state.eventLog.filter((e) => e.day === day);
  const topEvents = dayEvents.filter((e) => e.notable).slice(0, 6);
  const rumorsToday = state.rumors.filter((r) => r.createdDay === day);

  const headlines: string[] = [];
  if (topEvents.length === 0) {
    headlines.push(`Sol ${day} passed peacefully under the lunar domes.`);
  } else {
    for (const ev of topEvents.slice(0, 4)) {
      headlines.push(ev.text);
    }
  }
  if (rumorsToday.length > 0) {
    headlines.push(
      `${rumorsToday.length} new rumor${rumorsToday.length > 1 ? 's' : ''} circulated through the Moonbase.`
    );
  }

  return {
    day,
    headlines,
    topEvents,
    rumorCount: rumorsToday.length,
  };
}

export function buildAwaySummary(
  state: VillageState,
  sinceDay: number,
  sinceMinute: number
): string[] {
  const missed = state.eventLog.filter(
    (e) =>
      e.notable &&
      (e.day > sinceDay || (e.day === sinceDay && e.hour * 60 + e.minute > sinceMinute))
  );
  if (missed.length === 0) {
    return ['While you were away, the Moonbase kept a calm routine under the dome lights.'];
  }
  return missed
    .slice(0, 6)
    .map((e) => `[Sol ${e.day} ${String(e.hour).padStart(2, '0')}:00] ${e.text}`);
}
