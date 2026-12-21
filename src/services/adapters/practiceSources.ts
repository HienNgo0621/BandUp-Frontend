import type {HttpTransport} from '../http/httpTransport';
import {array,decode,obj,str,pr12,pending} from './common';
export function practiceSources(transport:HttpTransport,skill:'Reading'|'Listening',signal?:AbortSignal){
 if(!pr12)return Promise.resolve(pending('Source filters'));
 return transport.request({path:`/practice/sources?skill=${skill.toUpperCase()}`,signal,omitCredentials:true,decode:decode(v=>{const items=array(obj(v).items,str);if(items.some(s=>!s.trim())||new Set(items).size!==items.length)throw Error('Invalid source list');return items;})});
}
