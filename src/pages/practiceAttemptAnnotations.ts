import type { ExamAnnotation } from '../components/exam/ExamRoomFrame';
import type { AttemptAnnotation, AttemptAnnotationInput, AttemptSection } from '../services/domain/practiceAttempt';

function blocks(sections: AttemptSection[]) {
  const index = new Map<string, { sectionId: string; text: string }>();
  for (const section of sections) {
    if (section.content) index.set(`passage:${section.id}`, { sectionId: section.id, text: section.content });
    for (const group of section.groups) for (const question of group.questions) {
      index.set(`question:${question.id}`, { sectionId: section.id, text: question.prompt });
    }
  }
  return index;
}

function anchorPath(key: string) { return `//*[@data-exam-anchor="${key}"]/text()[1]`; }

export function annotationInputs(items: ExamAnnotation[], sections: AttemptSection[]): AttemptAnnotationInput[] {
  const index = blocks(sections);
  return items.flatMap((item): AttemptAnnotationInput[] => {
    const block = index.get(item.key);
    if (!block || !item.quote.trim() || block.text.slice(item.start, item.end) !== item.quote) return [];
    const xpath = anchorPath(item.key);
    const base = { sectionId: block.sectionId, selectedText: item.quote,
      anchor: { startXPath: xpath, endXPath: xpath, startOffset: item.start, endOffset: item.end } };
    if (item.kind === 'highlight') return [{ ...base, type: 'HIGHLIGHT' }];
    return item.note.trim() ? [{ ...base, type: 'NOTE', content: item.note }] : [];
  });
}

export function reviewAnnotations(annotations: AttemptAnnotation[], sections: AttemptSection[]) {
  const index = blocks(sections);
  const items: ExamAnnotation[] = [], unplaced: AttemptAnnotationInput[] = [];
  for (const { id: _id, createdAt: _createdAt, ...item } of annotations) {
    const match = /^\/\/\*\[@data-exam-anchor="((?:passage|question):[\da-f-]+)"\]\/text\(\)\[1\]$/i.exec(item.anchor.startXPath);
    const key = match?.[1];
    const block = key ? index.get(key) : undefined;
    const { startOffset: start, endOffset: end } = item.anchor;
    if (key && block?.sectionId === item.sectionId && item.anchor.startXPath === item.anchor.endXPath
        && block.text.slice(start, end) === item.selectedText) {
      items.push({ key, start, end, quote: item.selectedText, id: items.length + 1, kind: item.type === 'NOTE' ? 'note' : 'highlight', note: item.content ?? '' });
    } else unplaced.push(item);
  }
  return { items, unplaced };
}
