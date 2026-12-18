import {Button,type ButtonProps} from './Button';
import {Icon} from './Icon';
import type {IconName} from '../../types/navigation';
export function IconAction({label,icon,tone='view',...props}:Omit<ButtonProps,'children'|'size'|'aria-label'|'title'>&{label:string;icon:IconName;tone?:'view'|'edit'|'danger'|'success'|'manage'}){
 return <Button variant="outline" size="icon" {...props} className={'bu-icon-action '+(props.className??'')} data-tone={tone} aria-label={label} title={label}><Icon name={icon} size={18}/></Button>;
}
