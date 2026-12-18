import { Button } from '../ui/Button';
import { ReadingActivityCard } from './ReadingActivityCard';
import type { PreviewItem, PracticeSkill } from '../../data/practiceContent';
import type { ReactNode } from 'react';
import '../../styles/reading-library.css';

type CardSkill = PracticeSkill|'Mock Test';

export function PracticeCardView({ skill, title, tag, metadata, coverUrl, onPractice, disabled, startLabel = 'Start', secondary }: {
  skill: CardSkill; title: string; tag: string; metadata: string[]; coverUrl?: string|null;
  onPractice: () => void; disabled?: boolean; startLabel?: string; secondary?: ReactNode;
}) {
  const heading=title.startsWith(`${tag}: `)?title.slice(tag.length+2):title;
  return <ReadingActivityCard skill={skill} title={heading} label={tag} metadata={metadata} coverUrl={coverUrl}>
    <Button size="sm" disabled={disabled} onClick={onPractice}>{startLabel}</Button>
    {secondary}
  </ReadingActivityCard>;
}

export function PracticeCard({ skill,item,onPractice }: {skill:CardSkill;item:PreviewItem;sampleTo?:string;onPractice:()=>void}) {
  return <PracticeCardView skill={skill} title={item.title} tag={item.tag} metadata={item.meta.split(' · ')} onPractice={onPractice}/>;
}
