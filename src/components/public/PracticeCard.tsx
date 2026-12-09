import { Button } from '../ui/Button';
import { ReadingActivityCard } from './ReadingActivityCard';
import type { PreviewItem, PracticeSkill } from '../../data/practiceContent';
import '../../styles/reading-library.css';
export function PracticeCard({ skill,item,onPractice }: {skill:PracticeSkill|'Mock Test';item:PreviewItem;sampleTo?:string;onPractice:()=>void}) {
  const title=item.title.startsWith(`${item.tag}: `)?item.title.slice(item.tag.length+2):item.title;
  return <ReadingActivityCard skill={skill} title={title} label={item.tag} description={item.description} metadata={item.meta.split(' · ')}>
    <Button size="sm" onClick={onPractice}>Start</Button>
  </ReadingActivityCard>;
}
