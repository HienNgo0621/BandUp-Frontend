import type {AppRole} from '../../types/common';
const legacy:Record<string,string>={feedback:'feedback',forum:'forum','forum-post':'forum','forum-topic':'forum',history:'history',notes:'notes',plan:'study-plan',goals:'goals',progress:'progress','t-dash':'','a-dash':''};
export function notificationTarget(role:AppRole,route?:string,entityId?:string):string|null{
 if(!route)return null;
 const base='/workspace/'+role;
 if(Object.hasOwn(legacy,route)){
  if(route==='forum-post'&&entityId)return base+'/forum?post='+encodeURIComponent(entityId);
  return base+(legacy[route]?'/'+legacy[route]:'');
 }
 // Only known, same-role local post paths. Do not forward arbitrary URLs/query params.
 if(route.startsWith(base+'/forum?')){
  const post=new URLSearchParams(route.slice((base+'/forum?').length)).get('post');
  if(post&&post.length<=300)return base+'/forum?post='+encodeURIComponent(post);
 }
 return null;
}
