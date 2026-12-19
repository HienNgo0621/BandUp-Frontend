import {Button,type ButtonProps} from './Button';
import {Icon} from './Icon';
import type {IconName} from '../../types/navigation';
export function IconAction({label,icon,tone='view',iconOnly:compact=false,...props}:Omit<ButtonProps,'children'|'size'|'aria-label'|'title'>&{label:string;icon:IconName;tone?:'view'|'edit'|'danger'|'success'|'manage';iconOnly?:boolean}){
 const iconOnly=compact||tone==='manage';
 return <Button variant={tone==='danger'?'destructive':'outline'} size={iconOnly?'icon':'sm'} {...props} className={(iconOnly?'bu-icon-action bu-action-icon'+(tone==='manage'?' bu-more-action':''):'bu-text-action')+' '+(props.className??'')} data-tone={tone} aria-label={label} title={label}>{tone==='manage'?<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>:iconOnly?<Icon name={icon} size={19}/>:tone==='danger'&&icon==='trash'?<><Icon name="trash" size={14}/>{label}</>:label}</Button>;
}
