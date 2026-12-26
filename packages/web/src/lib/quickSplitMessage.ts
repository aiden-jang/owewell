import { Money, participantLabels } from '@owewell/shared';
import type { DraftItem, DraftPerson } from './quickSplitDraft';
import type { CalculatedSplit } from './quickSplitResult';

export function splitLabels(named: DraftPerson[], youId: string): Map<string, string> {
  const people = named.map(({ id, name }, index) => {
    const trimmed = name.trim();
    const displayName = /^you$/i.test(trimmed) ? (id === youId ? 'You' : `Person ${index + 1}`) : trimmed;
    return { userId: id, displayName };
  });
  const labels = participantLabels(people);
  // A literal "Sam (1)" can collide with the suffix assigned to two other Sams.
  const used = new Set<string>();
  for (const { userId } of people) {
    const label = labels.get(userId)!;
    let candidate = label;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) candidate = `${label} (${suffix++})`;
    used.add(candidate.toLowerCase());
    labels.set(userId, candidate);
  }
  return labels;
}

export function splitMessage(
  result: CalculatedSplit,
  items: DraftItem[],
  nameById: (id: string) => string,
): string {
  const { grandTotal, named, transfers, sharesByPerson, yourShareCents } = result;
  const title =
    items
      .find((item) => item.amount.trim() && item.description.trim() && !item.generatedTip)
      ?.description.trim() || 'Split';
  const equal = named.every(({ id }) => sharesByPerson[id] === yourShareCents);
  const lines = [
    `${title} · ${Money.fromCents(grandTotal).format()}`,
    `${named.length} people` + (equal ? ` · ${Money.fromCents(yourShareCents).format()} each` : ''),
    '',
  ];
  for (const { fromUserId, toUserId, amountCents } of transfers) {
    const from = nameById(fromUserId);
    const to = nameById(toUserId);
    lines.push(
      `${from === 'You' ? 'I owe' : from + ' owes'} ${to === 'You' ? 'me' : to} ${Money.fromCents(amountCents).format()}`,
    );
  }
  if (!transfers.length) lines.push('All settled up. Nobody owes anybody.');
  return lines.join('\n');
}
