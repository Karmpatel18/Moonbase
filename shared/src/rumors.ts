import { chance, pickOne, type RngState } from './rng.ts';
import { addMemory, clamp, ensureOpinion, shiftOpinion } from './opinions.ts';
import type {
  Rumor,
  RumorClaimType,
  VillageState,
  Villager,
} from './types.ts';

function getActorName(state: VillageState, id: string): string {
  const v = state.villagers.find((x) => x.id === id);
  if (v) return v.name;
  const p = state.players[id];
  if (p) return p.name;
  return 'someone';
}

export function spawnRumor(
  state: VillageState,
  params: {
    originEventId: string;
    originatorId: string;
    subjectId: string;
    targetId?: string;
    claimType: RumorClaimType;
    severity: number;
    text: string;
  }
): Rumor {
  state.nextEntitySeq++;
  const rumor: Rumor = {
    id: `rumor_${state.nextEntitySeq}`,
    originEventId: params.originEventId,
    originatorId: params.originatorId,
    subjectId: params.subjectId,
    targetId: params.targetId,
    claimType: params.claimType,
    severity: clamp(params.severity, 1, 5),
    text: params.text,
    createdDay: state.clock.day,
    createdHour: state.clock.hour,
    lineage: [
      {
        fromId: params.originatorId,
        toId: params.originatorId,
        day: state.clock.day,
        hour: state.clock.hour,
        believed: true,
        mutated: false,
        mutationNote: 'Originated rumor',
        claimSnapshot: params.text,
        severitySnapshot: clamp(params.severity, 1, 5),
      },
    ],
  };

  state.rumors.unshift(rumor);
  if (state.rumors.length > 48) state.rumors.length = 48;

  const originator = state.villagers.find((v) => v.id === params.originatorId);
  if (originator && !originator.believedRumorIds.includes(rumor.id)) {
    originator.believedRumorIds.unshift(rumor.id);
    if (originator.believedRumorIds.length > 14) {
      originator.believedRumorIds.length = 14;
    }
  }
  return rumor;
}

function mutateRumorText(
  rng: RngState,
  state: VillageState,
  rumor: Rumor,
  teller: Villager
): {
  mutated: boolean;
  newText: string;
  newSeverity: number;
  newSubjectId: string;
  note: string;
} {
  const isGossipy = teller.traits.includes('gossipy');
  const isGrumpy = teller.traits.includes('grumpy');
  const isHonest = teller.traits.includes('honest');

  const mutationProb = isHonest ? 0.14 : isGossipy ? 0.62 : 0.38;
  if (!chance(rng, mutationProb)) {
    return {
      mutated: false,
      newText: rumor.text,
      newSeverity: rumor.severity,
      newSubjectId: rumor.subjectId,
      note: 'Repeated accurately',
    };
  }

  const subjectName = getActorName(state, rumor.subjectId);
  const targetName = rumor.targetId ? getActorName(state, rumor.targetId) : null;

  const roll = nextMutationType(rng, isGrumpy, rumor.targetId !== undefined);

  if (roll === 'exaggerate') {
    const newSeverity = clamp(rumor.severity + 1, 1, 5);
    const additions = [
      `${subjectName} might be doing it on purpose to control the Moonbase stores`,
      `people say ${subjectName} has been doing this all week behind closed airlocks`,
      `it's worse than we thought — ${subjectName} allegedly hid extra supplies afterward`,
    ];
    return {
      mutated: true,
      newText: `${rumor.text}; ${pickOne(rng, additions)}`,
      newSeverity,
      newSubjectId: rumor.subjectId,
      note: `Exaggerated by ${teller.name} (severity ${rumor.severity} -> ${newSeverity})`,
    };
  }

  if (roll === 'flip_blame' && rumor.targetId && targetName) {
    const flippedText = `${targetName} actually provoked ${subjectName} first — ${rumor.text}`;
    return {
      mutated: true,
      newText: flippedText,
      newSeverity: rumor.severity,
      newSubjectId: rumor.targetId,
      note: `Blame shifted from ${subjectName} onto ${targetName} by ${teller.name}`,
    };
  }

  if (roll === 'drop_detail') {
    const vagueForms: Record<RumorClaimType, string> = {
      cheated: `${subjectName} overcharged someone at the Moonbase depot`,
      argued: `${subjectName} had a loud shouting match near the plaza`,
      hoarded: `${subjectName} was secretly stockpiling emergency rations`,
      helped: `${subjectName} quietly covered someone else's shift and supplies`,
      secret_discovery: `${subjectName} found strange readings near the lunar crystals`,
      sabotage: `${subjectName} was spotted tampering near the power relays`,
      stranger_whisper: `off-world visitors were whispering secrets with ${subjectName}`,
    };
    return {
      mutated: true,
      newText: vagueForms[rumor.claimType],
      newSeverity: rumor.severity,
      newSubjectId: rumor.subjectId,
      note: `Details dropped/generalized by ${teller.name}`,
    };
  }

  // merge with suspicion
  const suspicion =
    rumor.claimType === 'helped'
      ? `${subjectName} helped out, though some wonder what they want in return`
      : `${subjectName} was seen sneaking near the transit lock right after`;
  return {
    mutated: true,
    newText: `${rumor.text} (${suspicion})`,
    newSeverity: clamp(rumor.severity + (isGrumpy ? 1 : 0), 1, 5),
    newSubjectId: rumor.subjectId,
    note: `Merged suspicion added by ${teller.name}`,
  };
}

function nextMutationType(
  rng: RngState,
  isGrumpy: boolean,
  hasTarget: boolean
): 'exaggerate' | 'flip_blame' | 'drop_detail' | 'merge' {
  const options: Array<'exaggerate' | 'flip_blame' | 'drop_detail' | 'merge'> = [
    'exaggerate',
    'drop_detail',
    'merge',
  ];
  if (hasTarget) options.push('flip_blame');
  if (isGrumpy) options.push('exaggerate');
  return pickOne(rng, options);
}

export function passRumorBetween(
  state: VillageState,
  teller: Villager,
  listener: Villager,
  rumor: Rumor,
  whereId: string,
  whereName: string
): { believed: boolean; mutated: boolean; eventText: string } {
  const opTeller = ensureOpinion(listener, teller.id, state.clock.day);
  const opSubject = ensureOpinion(listener, rumor.subjectId, state.clock.day);

  const mutation = mutateRumorText(state.rng, state, rumor, teller);

  // Acceptance formula: trust in teller + bias against/toward subject + personality
  let acceptScore = 0.42 + opTeller.trust * 0.004;
  if (rumor.claimType === 'helped') {
    acceptScore += opSubject.affection * 0.003;
  } else {
    acceptScore -= opSubject.affection * 0.004;
  }
  if (listener.traits.includes('gossipy')) acceptScore += 0.16;
  if (listener.traits.includes('curious')) acceptScore += 0.1;
  if (listener.traits.includes('honest')) acceptScore -= 0.08;

  const believed = chance(state.rng, clamp(acceptScore, 0.12, 0.92));

  if (mutation.mutated) {
    rumor.text = mutation.newText;
    rumor.severity = mutation.newSeverity;
    rumor.subjectId = mutation.newSubjectId;
  }

  rumor.lineage.push({
    fromId: teller.id,
    toId: listener.id,
    day: state.clock.day,
    hour: state.clock.hour,
    believed,
    mutated: mutation.mutated,
    mutationNote: mutation.note,
    claimSnapshot: rumor.text,
    severitySnapshot: rumor.severity,
  });

  if (believed) {
    if (!listener.believedRumorIds.includes(rumor.id)) {
      listener.believedRumorIds.unshift(rumor.id);
      if (listener.believedRumorIds.length > 14) listener.believedRumorIds.length = 14;
    }

    const isPositive = rumor.claimType === 'helped' || rumor.claimType === 'secret_discovery';
    const delta = isPositive ? rumor.severity * 2.2 : -rumor.severity * 2.8;
    if (listener.id !== rumor.subjectId) {
      shiftOpinion(
        listener,
        rumor.subjectId,
        state.clock.day,
        delta * 0.7,
        delta * 0.6,
        delta * 0.5
      );
    }

    state.nextEntitySeq++;
    addMemory(listener, {
      id: `mem_${state.nextEntitySeq}`,
      eventId: rumor.originEventId,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [teller.id, rumor.subjectId],
      what: `heard_rumor_${rumor.claimType}`,
      whereId,
      whereName,
      emotionalWeight: isPositive ? 3 : -rumor.severity,
      certainty: clamp(0.45 + opTeller.trust * 0.003, 0.2, 0.85),
      sourceType: 'heard',
      sourceId: teller.id,
      rumorId: rumor.id,
      summary: `${teller.name} told me that ${rumor.text}`,
    });
  } else {
    // Listener doubts teller slightly if rumor felt wildly unfair
    if (opSubject.affection > 25) {
      shiftOpinion(listener, teller.id, state.clock.day, -3, -1, -2);
    }
  }

  return {
    believed,
    mutated: mutation.mutated,
    eventText: `${teller.name} whispered a rumor to ${listener.name}: "${rumor.text}" (${believed ? 'believed' : 'doubted'})`,
  };
}
