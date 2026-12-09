import { useCallback,useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
const skills=[['Listening','headphones','Listen and understand'],['Reading','book-open','Read and answer'],['Writing','pen-line','Develop your ideas'],['Speaking','mic','Practise speaking']] as const;
export function ExploreSkills(){const [open,setOpen]=useState(false);const close=useCallback(()=>setOpen(false),[]);
return <><button type="button" className="explore-skills-trigger" onClick={()=>setOpen(true)}>Explore more <Icon name="arrow-right" size={16}/></button><Modal open={open} title="What would you like to explore?" description="Choose a skill to browse its practice library." onClose={close} size="sm" className="practice-centered-dialog"><div className="explore-skills-grid">{skills.map(([skill,icon,description])=><Link key={skill} to={`/practice/${skill.toLowerCase()}`} onClick={close}><Icon name={icon} size={22}/><strong>{skill}</strong><small>{description}</small></Link>)}</div></Modal></>}
