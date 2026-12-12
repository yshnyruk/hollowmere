// What each villager says, chosen from the player's progress. Pure: returns a
// script the scene plays; the scene applies the effect after the lines.
import { canAccept, questStatus, questProgress, QUESTS } from './rules.js';

export const NPCS = {
  maren: { name: 'Elder Maren', frame: 100 },
  hob: { name: 'Hob the Blacksmith', frame: 86 },
  wren: { name: 'Wren the Merchant', frame: 99 },
  tomas: { name: 'Tomas the Farmer', frame: 88 },
  bryn: { name: 'Bryn the Guard', frame: 96 },
};

// Returns { name, lines, offer?, complete?, shop? }.
// offer: quest id the player may accept; complete: quest id to hand in.
export function talk(state, npcId) {
  const name = NPCS[npcId].name;
  const say = (lines, extra = {}) => ({ name, lines, ...extra });

  if (npcId === 'maren') {
    if (state.ended) return say(['Hollowmere sleeps easy because of you, hero.']);
    const s = questStatus(state, 'slimes');
    if (s === 'none') {
      return say([
        'Welcome, traveller. I am Elder Maren.',
        'Hollowmere is quiet, but Whisperwood to the east has turned strange. Slimes ooze out of it each night.',
        'Could you drive five of them back? Take your sword and be brave.',
      ], { offer: 'slimes' });
    }
    if (s === 'active') {
      if (questProgress(state, 'slimes').done) {
        return say(['You did it! The fields are safe again. Take this for your trouble.'], { complete: 'slimes' });
      }
      const have = questProgress(state, 'slimes').parts[0][1];
      return say([`Whisperwood lies east of the village. Slimes beaten so far: ${have} of 5.`]);
    }
    const w = questStatus(state, 'warlock');
    if (w === 'none' && canAccept(state, 'warlock')) {
      return say([
        'Now the true trouble. The Warlock Vexmoor has taken Ashen Keep, north of Whisperwood.',
        'The gate opens for those I send. Find the key inside, open the inner door and end him.',
        'Visit Wren for potions and a shield first, and grow strong. Will you go?',
      ], { offer: 'warlock' });
    }
    if (w === 'active') return say(['Ashen Keep is north through Whisperwood. Find the key, then face Vexmoor.']);
    return say(['Hollowmere sleeps easy because of you, hero.']);
  }

  if (npcId === 'hob') {
    const s = questStatus(state, 'hammer');
    if (s === 'none') {
      return say([
        'Ah, a sword-bearer! I am Hob. I would forge you something fine, but my hammer is gone.',
        'I dropped it fleeing the spiders in Whisperwood, deep in the south-east. Fetch it and I will reforge your blade.',
      ], { offer: 'hammer' });
    }
    if (s === 'active') {
      if (state.hasHammer) return say(['My hammer! Give me a moment at the anvil...'], { complete: 'hammer' });
      return say(['My hammer lies deep in Whisperwood, south-east, near the spiders. Be careful.']);
    }
    return say(['That blade rings true now. Strike hard!']);
  }

  if (npcId === 'wren') {
    return say(['Potions and shields, fresh today. What can I get you?'], { shop: true });
  }

  if (npcId === 'tomas') {
    if (state.ended) return say(['The fields have never been greener. Thank you!']);
    if (questStatus(state, 'slimes') === 'none') return say(['Slimes ate half my cabbages. Elder Maren is asking for help.']);
    if (state.level < 3) return say(['Slimes are easy, but bats and spiders hit harder. Keep potions on hand and press Q to drink one.']);
    return say(['Spiders drop more gold, they say. Strong hearts need rest, so mind your health.']);
  }

  if (npcId === 'bryn') {
    if (!state.shield) return say(['Halt. The path east is dangerous. A shield from Wren will blunt every hit.']);
    return say(['Move with the arrows or WASD, Space to swing. Stay sharp out there.']);
  }
  return say(['...']);
}

export function questLog(state) {
  return Object.values(QUESTS).map((q) => {
    const st = questStatus(state, q.id);
    return { id: q.id, title: q.title, status: st, goal: q.goal, progress: st === 'active' ? questProgress(state, q.id).parts : [] };
  }).filter((q) => q.status !== 'none');
}
